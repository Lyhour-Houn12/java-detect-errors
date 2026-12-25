import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pedes import create_app  # noqa: E402


@pytest.fixture(scope="session")
def client(tmp_path_factory):
    database = tmp_path_factory.mktemp("db") / "test.sqlite3"
    return create_app({"DATABASE": str(database)}).test_client()


@pytest.fixture(scope="session")
def analyze(client):
    def run(code):
        response = client.post("/api/analyze", json={"code": code})
        assert response.status_code == 200, response.get_json()
        return response.get_json()["results"]
    return run
