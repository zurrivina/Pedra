import os
import pandas as pd
from pathlib import Path
from typing import Dict, Optional
import logging

from app import models, crud

logger = logging.getLogger(__name__)

class FileSyncService:
    """Service for synchronizing file system structure with database"""

    def __init__(self, base_path: str = None):
        if base_path is None:
            # Default to 3dmodels in project root
            project_root = Path(__file__).resolve().parents[2]
            base_path = project_root / "3dmodels"
        self.base_path = Path(base_path)

    def scan_and_sync(self, db) -> Dict[str, int]:
        """Scan directory structure and sync to database"""
        stats = {"schools": 0, "sectors": 0, "blocks": 0, "routes": 0}

        # Scan all schools (top level directories)
        for school_path in self.base_path.iterdir():
            if not school_path.is_dir():
                continue

            school_dir_name = school_path.name
            school = self._sync_school(db, school_dir_name)
            if school:
                stats["schools"] += 1

                # Scan sectors within school
                for sector_path in school_path.iterdir():
                    if not sector_path.is_dir():
                        continue

                    sector_dir_name = sector_path.name
                    sector = self._sync_sector(db, sector_dir_name, school)
                    if sector:
                        stats["sectors"] += 1

                        # Scan blocks within sector
                        for block_path in sector_path.iterdir():
                            if not block_path.is_dir():
                                continue

                            block_dir_name = block_path.name
                            block = self._sync_block(db, block_dir_name, block_path, sector)
                            if block:
                                stats["blocks"] += 1

                                # Load routes from parquet file
                                routes_count = self._sync_routes(db, block_path, block)
                                stats["routes"] += routes_count

        # Update computed statistics
        self._update_statistics(db)

        return stats

    def _dir_to_name(self, dir_name: str) -> str:
        return dir_name.replace("_", " ").title()

    def _sync_school(self, db, school_dir_name: str) -> Optional[models.School]:
        """Sync a school directory to database"""
        # Check if school exists by name
        display_name = self._dir_to_name(school_dir_name)
        school = crud.get_school_by_name(db, display_name)
        if school:
            return school

        # Create new school with simple name (UUID auto-generated)
        school_data = {
            "name": display_name,
            "geometry": None
        }

        school = crud.create_school(db, school_data)
        logger.info(f"Created school: {display_name}")
        return school

    def _sync_sector(self, db, sector_dir_name: str, school: models.School) -> Optional[models.Sector]:
        """Sync a sector directory to database"""
        # Check if sector exists by name and school
        display_name = self._dir_to_name(sector_dir_name)
        sector = crud.get_sector_by_name(db, display_name, school.id)
        if sector:
            return sector

        # Create new sector with simple name (UUID auto-generated)
        sector_data = {
            "school_id": school.id,
            "school_name": school.name,
            "name": display_name,
            "geometry": None
        }

        sector = crud.create_sector(db, sector_data)
        logger.info(f"Created sector: {display_name} in school {school.name}")
        return sector

    def _sync_block(self, db, block_dir_name: str, block_path: Path, sector: models.Sector) -> Optional[models.Block]:
        """Sync a block directory to database"""
        # Check if block exists by name and sector
        display_name = self._dir_to_name(block_dir_name)
        block = crud.get_block_by_name(db, display_name, sector.id)
        if block:
            return block

        # Check for 3D model file (coordinates will come from here later)
        model_path = None
        for ext in [".glb", ".gltf", ".obj"]:
            model_file = block_path / f"model{ext}"
            if model_file.exists():
                model_path = str(model_file.relative_to(self.base_path))
                break

        if model_path is None:
            logger.warning(f"No 3D model file found for block {display_name} in sector {sector.name}")

        # Create new block with simple name (UUID auto-generated)
        block_data = {
            "sector_id": sector.id,
            "sector_name": sector.name,
            "school_id": sector.school_id,
            "school_name": sector.school_name,
            "name": display_name,
            "model_path": model_path,
            "geometry": None,
        }

        block = crud.create_block(db, block_data)
        logger.info(f"Created block: {block_name} in sector {sector.name}")
        return block

    def _sync_routes(self, db, block_path: Path, block: models.Block) -> int:
        """Sync routes from parquet file"""
        routes_file = block_path / "routes.parquet"
        if not routes_file.exists():
            return 0

        try:
            # Read parquet file
            df = pd.read_parquet(routes_file)

            routes_created = 0
            for _, row in df.iterrows():
                route_name = row.get("name", f"Route {routes_created + 1}")

                # Check if route exists by name and block
                existing_route = crud.get_route_by_name(db, route_name, block.id)
                if existing_route:
                    continue

                # Create route data (UUID auto-generated)
                route_data = {
                    "school_id": block.school_id,
                    "school_name": block.school_name,
                    "sector_id": block.sector_id,
                    "sector_name": block.sector_name,
                    "block_id": block.id,
                    "block_name": block.name,
                    "name": route_name,
                    "grade": row.get("grade", "Unknown"),
                    "grade_ss": row.get("grade_ss"),
                    "length": row.get("length"),
                    "height": row.get("height"),
                    "geometry": row.get("geometry")
                }

                crud.create_route(db, route_data)
                routes_created += 1

            logger.info(f"Created {routes_created} routes for block {block.name}")
            return routes_created

        except Exception as e:
            logger.error(f"Failed to read routes from {routes_file}: {e}")
            return 0

    def _update_statistics(self, db):
        """Update computed statistics for blocks, sectors, and schools from routes"""
        # Statistics tracking disabled - metadata field not in models
        # Consider adding metadata JSON field to models if statistics storage is needed
        pass