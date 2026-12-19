"""Render the baseline PostgreSQL migration and the portable SQLite query catalogue."""

from sqlalchemy import create_mock_engine
from pathlib import Path
from app.database import Base
from app.services.sql_library import SQL_QUERIES

sql = Path("sql")
ddl = [
    "CREATE ROLE atlas_api NOLOGIN;",
    "CREATE SCHEMA atlas;",
    "REVOKE ALL ON SCHEMA atlas FROM PUBLIC;",
    "GRANT USAGE ON SCHEMA atlas TO atlas_api;",
    "ALTER ROLE atlas_api SET search_path TO atlas, pg_catalog;",
    "SET LOCAL search_path TO atlas, pg_catalog;",
]


def dump(statement, *args, **kwargs):
    ddl.append(str(statement.compile(dialect=engine.dialect)).strip() + ";")


engine = create_mock_engine("postgresql+psycopg://", dump)
Base.metadata.create_all(engine, checkfirst=False)
ddl.append("""CREATE FUNCTION atlas_round(double precision, integer) RETURNS numeric
LANGUAGE SQL IMMUTABLE STRICT SET search_path = pg_catalog AS 'SELECT round($1::numeric,$2)';
REVOKE ALL ON FUNCTION atlas_round(double precision,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas_round(double precision,integer) TO atlas_api;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA atlas TO atlas_api;""")
for table in Base.metadata.sorted_tables:
    permissions = "SELECT, INSERT"
    if table.name in ("sessions", "rate_windows"):
        permissions += ", DELETE"
    if table.name in ("investigations", "reports", "rate_windows"):
        permissions += ", UPDATE"
    ddl.append(f"""ALTER TABLE {table.name} ENABLE ROW LEVEL SECURITY;
GRANT {permissions} ON {table.name} TO atlas_api;
CREATE POLICY api_only ON {table.name} FOR ALL TO atlas_api USING (true) WITH CHECK (true);""")
(sql / "schema.sql").write_text(
    "BEGIN;\n" + "\n".join(ddl) + "\nCOMMIT;\n", encoding="utf8"
)
(sql / "queries.sql").write_text(
    "\n\n".join(f"-- {q['id']}. {q['title']}\n{q['sql']}" for q in SQL_QUERIES),
    encoding="utf8",
)
