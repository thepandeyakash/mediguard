"""Shared pytest fixtures.

Tests never read backend/.env (``_env_file=None``) and never call live APIs.
"""

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app

TEST_API_KEY = "test-ocr-key-not-a-real-secret"

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 32
PDF_BYTES = b"%PDF-1.4\n% synthetic test file\n"


def build_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "_env_file": None,
        "ocr_space_api_key": TEST_API_KEY,
        "max_upload_size_mb": 1,
    }
    values.update(overrides)
    return Settings(**values)  # type: ignore[arg-type]


@pytest.fixture
def settings() -> Settings:
    return build_settings()


@pytest.fixture
def client(settings: Settings):
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def unconfigured_client():
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: build_settings(ocr_space_api_key=None)
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def valid_png() -> bytes:
    return PNG_BYTES


@pytest.fixture
def valid_pdf() -> bytes:
    return PDF_BYTES


def ocr_success_payload(
    text: str = "Amoxicillin 500 mg\nParacetamol 650 mg",
) -> dict[str, object]:
    return {
        "ParsedResults": [
            {
                "FileParseExitCode": 1,
                "ParsedText": text,
                "ErrorMessage": None,
                "ErrorDetails": None,
            }
        ],
        "OCRExitCode": 1,
        "IsErroredOnProcessing": False,
        "ErrorMessage": None,
        "ErrorDetails": None,
        "ProcessingTimeInMilliseconds": "1234",
    }
