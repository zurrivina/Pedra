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
        self.base_path.mkdir(parents=True, exist_ok=True)

    def scan_and_sync(self, db) -> Dict[str, int]:
        """Scan directory structure and sync to database"""
        stats = {"schools": 0, "sectors": 0, "blocks": 0, "routes": 0}

        # Scan all schools (top level directories)
        for school_path in self.base_path.iterdir():
            if not school_path.is_dir():
                continue

            school_id = school_path.name
            school = self._sync_school(db, school_id)
            if school:
                stats["schools"] += 1

                # Scan sectors within school
                for sector_path in school_path.iterdir():
                    if not sector_path.is_dir():
                        continue

                    sector_id = sector_path.name
                    sector = self._sync_sector(db, sector_id, school_id)
                    if sector:
                        stats["sectors"] += 1

                        # Scan blocks within sector
                        for block_path in sector_path.iterdir():
                            if not block_path.is_dir():
                                continue

                            block_id = block_path.name
                            block = self._sync_block(db, block_id, block_path, sector_id, school_id)
                            if block:
                                stats["blocks"] += 1

                                # Load routes from parquet file
                                routes_count = self._sync_routes(db, block_path, block_id)
                                stats["routes"] += routes_count

        # Update computed statistics
        self._update_statistics(db)

        return stats

    def _sync_school(self, db, school_id: str) -> Optional[models.School]:
        """Sync a school directory to database"""
        # Check if school exists
        school = crud.get_school_by_id(db, school_id)
        if school:
            return school

        # Create new school with simple name
        school_data = {
            "id": school_id,
            "name": school_id.replace("_", " ").title(),
            "description": f"Climbing school"
        }

        school = crud.create_school(db, school_data)
        logger.info(f"Created school: {school_id}")
        return school

    def _sync_sector(self, db, sector_id: str, school_id: str) -> Optional[models.Sector]:
        """Sync a sector directory to database"""
        # Check if sector exists
        sector = crud.get_sector_by_id(db, sector_id)
        if sector:
            return sector

        # Create new sector with simple name
        sector_data = {
            "id": sector_id,
            "school_id": school_id,
            "name": sector_id.replace("_", " ").title(),
            "description": f"Sector"
        }

        sector = crud.create_sector(db, sector_data)
        logger.info(f"Created sector: {sector_id} in school {school_id}")
        return sector

    def _sync_block(self, db, block_id: str, block_path: Path, sector_id: str, school_id: str) -> Optional[models.Block]:
        """Sync a block directory to database"""
        # Check if block exists
        block = crud.get_block_by_id(db, block_id)
        if block:
            return block

        # Check for 3D model file (coordinates will come from here later)
        model_path = None
        for ext in [".glb", ".gltf", ".obj"]:
            model_file = block_path / f"model{ext}"
            if model_file.exists():
                model_path = str(model_file.relative_to(self.base_path))
                break

        # Create new block with simple name
        block_data = {
            "id": block_id,
            "sector_id": sector_id,
            "school_id": school_id,
            "name": block_id.replace("_", " ").title(),
            "description": f"Boulder block",
            "geometry": None,  # Will be computed from 3D model later
            "model_path": model_path,
            "metadata": {}  # Will be populated with route statistics
        }

        block = crud.create_block(db, block_data)
        logger.info(f"Created block: {block_id} in sector {sector_id}")
        return block

    def _sync_routes(self, db, block_path: Path, block_id: str) -> int:
        """Sync routes from parquet file"""
        routes_file = block_path / "routes.parquet"
        if not routes_file.exists():
            return 0

        try:
            # Read parquet file
            df = pd.read_parquet(routes_file)

            routes_created = 0
            for _, row in df.iterrows():
                route_id = str(row.get("id", f"{block_id}_{routes_created}"))

                # Check if route exists
                existing_route = crud.get_route_by_id(db, route_id)
                if existing_route:
                    continue

                # Create route data
                route_data = {
                    "id": route_id,
                    "block_id": block_id,
                    "name": row.get("name", f"Route {routes_created + 1}"),
                    "grade": row.get("grade", "Unknown"),
                    "description": row.get("description", ""),
                    "geometry": row.get("geometry"),  # WKB geometry if present
                    "metadata": row.get("characteristics", {}).to_dict() if hasattr(row.get("characteristics"), "to_dict") else row.get("characteristics", {})
                }

                crud.create_route(db, route_data)
                routes_created += 1

            logger.info(f"Created {routes_created} routes for block {block_id}")
            return routes_created

        except Exception as e:
            logger.error(f"Failed to read routes from {routes_file}: {e}")
            return 0

    def _update_statistics(self, db):
        """Update computed statistics for blocks, sectors, and schools from routes"""
        # Update block statistics based on routes
        blocks = crud.get_blocks(db)
        for block in blocks:
            routes = crud.get_routes_by_block(db, block.id)
            if routes:
                # Compute statistics from routes
                grades = [route.grade for route in routes if route.grade and route.grade != "Unknown"]
                difficulties = sorted(list(set(grades))) if grades else []

                block.metadata = {
                    "total_problems": len(routes),
                    "difficulties": difficulties,
                    "grade_range": f"{min(difficulties)} - {max(difficulties)}" if difficulties else "Unknown"
                }
                db.commit()

        # Update sector statistics (aggregate from blocks)
        sectors = crud.get_sectors(db)
        for sector in sectors:
            blocks = crud.get_blocks_by_sector(db, sector.id)
            total_problems = sum(block.metadata.get("total_problems", 0) for block in blocks)
            all_difficulties = []
            for block in blocks:
                all_difficulties.extend(block.metadata.get("difficulties", []))

            sector.metadata = {
                "total_problems": total_problems,
                "difficulties": sorted(list(set(all_difficulties)))
            }
            db.commit()

        # Update school statistics (aggregate from sectors)
        schools = crud.get_schools(db)
        for school in schools:
            sectors = crud.get_sectors_by_school(db, school.id)
            total_problems = sum(sector.metadata.get("total_problems", 0) for sector in sectors)
            all_difficulties = []
            for sector in sectors:
                all_difficulties.extend(sector.metadata.get("difficulties", []))

            school.metadata = {
                "total_problems": total_problems,
                "difficulties": sorted(list(set(all_difficulties)))
            }
            db.commit()