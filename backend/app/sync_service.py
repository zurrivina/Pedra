import logging
from pathlib import Path
from typing import Dict, Optional, Tuple

import h3

from app import crud, models
from app.geo import block_geo

logger = logging.getLogger(__name__)


class FileSyncService:
    """Imports the 3dmodels/ directory structure into the database.

    The import is additive: entities matched by name are reused and nothing
    is ever deleted (rename or remove directories in 3dmodels/ and the old
    rows stay). The caller owns the transaction: one commit at the end,
    all-or-nothing.
    """

    def __init__(self, base_path: str = None):
        if base_path is None:
            project_root = Path(__file__).resolve().parents[2]
            base_path = project_root / "3dmodels"
        self.base_path = Path(base_path)

    def scan_and_sync(self, db) -> Dict[str, int]:
        """Scan directory structure and import it. Stats count created rows."""
        stats = {"schools": 0, "sectors": 0, "blocks": 0, "routes": 0}

        for school_path in self.base_path.iterdir():
            if not school_path.is_dir():
                continue

            school, created = self._sync_school(db, school_path.name)
            if created:
                stats["schools"] += 1
            if school is None:
                continue

            # Flat layout: problems.json directly in school directory
            if (school_path / "problems.json").exists():
                stats["routes"] += self._sync_problems(
                    db, school_path / "problems.json",
                    school.id, school.name, None, None, None, None,
                )
                continue

            # Hierarchical layout: school/sector/block/problems.json
            for sector_path in school_path.iterdir():
                if not sector_path.is_dir():
                    continue

                sector, created = self._sync_sector(db, sector_path.name, school)
                if created:
                    stats["sectors"] += 1
                if sector is None:
                    continue

                for block_path in sector_path.iterdir():
                    if not block_path.is_dir():
                        continue

                    block, created = self._sync_block(db, block_path.name, block_path, sector)
                    if created:
                        stats["blocks"] += 1
                    if block is None:
                        continue
                    stats["routes"] += self._sync_problems(
                        db, block_path / "problems.json",
                        block.school_id, block.school_name,
                        block.sector_id, block.sector_name,
                        block.id, block.name,
                    )

        return stats

    def _dir_to_name(self, dir_name: str) -> str:
        return dir_name.replace("_", " ").title()

    def _sync_school(self, db, school_dir_name: str) -> Tuple[Optional[models.School], bool]:
        display_name = self._dir_to_name(school_dir_name)
        school = crud.get_school_by_name(db, display_name)
        if school:
            return school, False
        school = crud.create_school(db, {"name": display_name, "geometry": None})
        logger.info("Created school: %s", display_name)
        return school, True

    def _sync_sector(self, db, sector_dir_name: str, school: models.School) -> Tuple[Optional[models.Sector], bool]:
        display_name = self._dir_to_name(sector_dir_name)
        sector = crud.get_sector_by_name(db, display_name, school.id)
        if sector:
            return sector, False
        sector = crud.create_sector(db, {
            "school_id": school.id, "school_name": school.name,
            "name": display_name, "geometry": None,
        })
        logger.info("Created sector: %s in school %s", display_name, school.name)
        return sector, True

    def _sync_block(self, db, block_dir_name: str, block_path: Path, sector: models.Sector) -> Tuple[Optional[models.Block], bool]:
        display_name = self._dir_to_name(block_dir_name)
        lat, lng = block_geo(block_path)

        block = crud.get_block_by_name(db, display_name, sector.id)
        if block:
            # Files are the source of truth: heal a missing/stale location so
            # re-import fixes old bad centroids without wiping the DB.
            if lat is not None and (block.centroid_lat, block.centroid_lng) != (lat, lng):
                block.centroid_lat = lat
                block.centroid_lng = lng
                block.h3_index = h3.latlng_to_cell(lat, lng, 15)
            return block, False

        # Store the block's directory path relative to 3dmodels/ (for tile loading)
        model_path = str(block_path.relative_to(self.base_path))

        # Derive location + H3 from the block's 3D model
        create_data = {
            "sector_id": sector.id, "sector_name": sector.name,
            "school_id": sector.school_id, "school_name": sector.school_name,
            "name": display_name, "model_path": model_path, "geometry": None,
        }
        if lat is not None and lng is not None:
            create_data["centroid_lat"] = lat
            create_data["centroid_lng"] = lng
            create_data["h3_index"] = h3.latlng_to_cell(lat, lng, 15)

        block = crud.create_block(db, create_data)
        logger.info("Created block: %s in sector %s", display_name, sector.name)
        return block, True

    def _sync_problems(self, db, problems_file: Path,
                       school_id, school_name,
                       sector_id, sector_name,
                       block_id, block_name) -> int:
        """Load problems.json and create routes. Works for both flat and hierarchical layouts."""
        from app.problems_reader import load_problems

        if not problems_file.exists():
            return 0

        problems = load_problems(str(problems_file))
        routes_created = 0

        for problem in problems:
            route_name = problem["name"]

            # Route identity is (name, block): the same route name in
            # another block of the same school is a different route.
            existing = crud.get_route_by_name(db, route_name, block_id)
            if existing:
                # Files are the source of truth: refresh mutable fields so
                # grade/geometry edits propagate on re-import.
                existing.grade = problem.get("grade")
                existing.grade_ss = problem.get("grade_ss")
                existing.length = problem.get("length")
                existing.height = problem.get("height")
                existing.geometry = problem.get("geometry")
                continue

            crud.create_route(db, {
                "school_id": school_id, "school_name": school_name,
                "sector_id": sector_id, "sector_name": sector_name,
                "block_id": block_id, "block_name": block_name,
                "name": route_name,
                "grade": problem.get("grade"),
                "grade_ss": problem.get("grade_ss"),
                "length": problem.get("length"),
                "height": problem.get("height"),
                "geometry": problem.get("geometry"),
            })
            routes_created += 1

        if routes_created:
            label = block_name or school_name
            logger.info("Created %d routes for %s", routes_created, label)
        return routes_created
