"""The schema renderer must work in a new process, before an API import."""

from pathlib import Path
import re
import subprocess
import sys


def test_postgres_baseline_is_complete_and_reproducible(tmp_path):
    root = Path(__file__).resolve().parents[1]
    (tmp_path / "sql").mkdir()
    (tmp_path / "scripts").mkdir()
    # Run a fresh copy so the test can never modify a checked-in migration.
    source = root / "scripts" / "schema.py"
    target = tmp_path / "scripts" / "schema.py"
    target.write_bytes(source.read_bytes())
    subprocess.run(
        [
            sys.executable,
            "-c",
            "import runpy,sys; runpy.run_path(sys.argv[1])",
            str(target),
        ],
        cwd=root,
        check=True,
    )
    for name in ("schema.sql", "queries.sql"):
        artifact = (tmp_path / "sql" / name).read_text(encoding="utf-8")
        assert artifact == (root / "sql" / name).read_text(encoding="utf-8")
    schema = (tmp_path / "sql" / "schema.sql").read_text(encoding="utf-8")
    tables = set(re.findall(r"CREATE TABLE (\w+)", schema))
    assert tables == {
        "transactions",
        "detection_results",
        "dataset_metadata",
        "users",
        "reports",
        "investigations",
        "audit_events",
        "sessions",
        "rate_windows",
    }
    for table in tables:
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;" in schema
        assert f"CREATE POLICY api_only ON {table} FOR ALL TO atlas_api" in schema
    assert "GRANT SELECT, INSERT ON transactions TO atlas_api;" in schema
    assert "GRANT SELECT, INSERT ON audit_events TO atlas_api;" in schema
