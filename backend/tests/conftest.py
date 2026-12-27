"""Tests use a throwaway database so they never add rows to the real experiment history. Models are the real trained artifacts."""
import os
import tempfile
from pathlib import Path

os.environ["RENALAI_DATABASE_URL"] = f"sqlite:///{Path(tempfile.mkdtemp(prefix='renalai-test-')).as_posix()}/test.db"

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def demo(client):
    return {e["name"]: e for e in client.get("/api/schema").json()["examples"]}
