import os
import tempfile

# ponytail: DuckDB :memory: creates per-connection databases, breaking tests
# that need shared tables. Use a temp file so all connections share state.
_db_path = tempfile.mktemp(suffix='.duckdb')
os.environ.setdefault("DATABASE_URL", f"duckdb:///{_db_path}")
