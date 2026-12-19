import os, tempfile
from pathlib import Path
import pytest

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.update(
    DATABASE_URL="sqlite:///" + (Path(tmp.name) / "test.db").as_posix(), APP_ENV="test"
)
from scripts.generate_and_seed import seed_database


@pytest.fixture(scope="session", autouse=True)
def seed():
    seed_database(1200, 42)
