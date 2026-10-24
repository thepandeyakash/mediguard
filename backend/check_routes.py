# ruff: noqa: I001

import sys

from fastapi.testclient import TestClient

sys.path.append("backend")
from app.main import app  # noqa: E402


client = TestClient(app)
print("health status", client.get("/health").status_code)
print("analysis check status", client.post("/analysis/check", json={"medicines": []}).status_code)
