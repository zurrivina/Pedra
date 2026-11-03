import logging
from pathlib import Path
from typing import Dict, Tuple

import h3

from app import crud, models
from app.geo import block_geo
from app.problems_reader import load_problems

logger = logging.getLogger(__name__)

ROUTE_FIELDS = ("grade", "grade_ss", "length", "height", "geometry")


class FileSyncService:
    """Imports the 3dmodels/ directory structure into the database.

    Entities matched by name are reused; schools, sectors and blocks whose
    directory is gone are deleted with their routes (a rename is a delete
    plus a create). The caller owns the transaction: one commit at the end,
    all-or-nothing.
    """

    def __init__(self, base_path: str):
        self.base_path = Path(base_path)

    def scan_and_sync(self, db) -> Dict[str, int]:
        """Scan directory structure and import it.

        Stats count created rows; stats["deleted"] counts rows removed because
        their directory is gone.
        """
        stats = {"schools": 0, "sectors": 0, "blocks": 0, "routes": 0}
        seen = {"schools": set(), "sectors": set(), "blocks": set()}
        if not self.base_path.is_dir():
            raise ValueError(f"Models directory {self.base_path} does not exist")

        for school_path in self.base_path.iterdir():
            if not school_path.is_dir():
                continue

            school, created = self._sync_school(db, school_path.name)
            seen["schools"].add(school.id)
            if created:
                stats["schools"] += 1

            # Hierarchical layout: school/sector/block/problems.json
            for sector_path in school_path.iterdir():
                if not sector_path.is_dir():
                    continue

                sector, created = self._sync_sector(db, sector_path.name, school)
                seen["sectors"].add(sector.id)
                if created:
                    stats["sectors"] += 1

                for block_path in sector_path.iterdir():
                    if not block_path.is_dir():
                        continue

                    block, created = self._sync_block(db, block_path.name, block_path, sector)
                    seen["blocks"].add(block.id)
                    if created:
                        stats["blocks"] += 1
                    stats["routes"] += self._sync_problems(db, block, block_path / "problems.json")

        # An unmounted volume or drive looks like an empty tree: never let it wipe the DB.
        if not seen["blocks"]:
            raise ValueError(f"No block directories found in {self.base_path}; refusing to delete anything")
        stats["deleted"] = self._delete_missing(db, seen)
        return stats

    def _delete_missing(self, db, seen) -> Dict[str, int]:
        """Delete rows whose directory is gone, children first (no ORM cascade in DuckDB)."""
        stale = {
            "routes": db.query(models.Route).filter(models.Route.block_id.notin_(seen["blocks"])),
            "blocks": db.query(models.Block).filter(models.Block.id.notin_(seen["blocks"])),
            "sectors": db.query(models.Sector).filter(models.Sector.id.notin_(seen["sectors"])),
            "schools": db.query(models.School).filter(models.School.id.notin_(seen["schools"])),
        }
        deleted = {}
        for key, query in stale.items():  # dict order = delete order
            # count() first: duckdb_engine reports rowcount -1 for DELETE.
            deleted[key] = query.count()
            if deleted[key]:
                query.delete(synchronize_session=False)
        if any(deleted.values()):
            logger.info("Deleted rows whose directory is gone: %s", deleted)
        return deleted

    def _dir_to_name(self, dir_name: str) -> str:
        return dir_name.replace("_", " ").title()

    def _sync_school(self, db, school_dir_name: str) -> Tuple[models.School, bool]:
        display_name = self._dir_to_name(school_dir_name)
        school = crud.get_school_by_name(db, display_name)
        if school:
            return school, False
        school = crud.create_school(db, {"name": display_name, "geometry": None})
        logger.info("Created school: %s", display_name)
        return school, True

    def _sync_sector(self, db, sector_dir_name: str, school: models.School) -> Tuple[models.Sector, bool]:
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

    def _sync_block(self, db, block_dir_name: str, block_path: Path, sector: models.Sector) -> Tuple[models.Block, bool]:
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

    def _sync_problems(self, db, block: models.Block, problems_file: Path) -> int:
        """Load problems.json and create routes."""
        routes_created = 0

        for problem in load_problems(str(problems_file)):
            fields = {k: problem.get(k) for k in ROUTE_FIELDS}

            # Route identity is (name, block): the same route name in
            # another block of the same school is a different route.
            existing = crud.get_route_by_name(db, problem["name"], block.id)
            if existing:
                # Files are the source of truth: refresh mutable fields so
                # grade/geometry edits propagate on re-import.
                for k, v in fields.items():
                    setattr(existing, k, v)
                continue

            crud.create_route(db, {
                "school_id": block.school_id, "school_name": block.school_name,
                "sector_id": block.sector_id, "sector_name": block.sector_name,
                "block_id": block.id, "block_name": block.name,
                "name": problem["name"],
                **fields,
            })
            routes_created += 1

        if routes_created:
            logger.info("Created %d routes for %s", routes_created, block.name)
        return routes_created
