import respx
from httpx import Response

from app.core.config import get_settings
from app.core.errors import ApiError
from tests.conftest import JPEG_BYTES, TEST_API_KEY, build_settings

OCR_URL = "https://api.ocr.space/parse/image"


def post_file(client, content: bytes, filename: str, content_type: str):
    return client.post(
        "/ocr/extract",
        files={"file": (filename, content, content_type)},
    )


def test_missing_file_is_rejected(client):
    response = client.post("/ocr/extract")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "missing_file"


def test_unsupported_extension_is_rejected(client):
    response = post_file(client, b"hello", "notes.txt", "text/plain")

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "unsupported_file_type"


def test_declared_content_type_must_match_extension(client, valid_png):
    response = post_file(client, valid_png, "prescription.png", "text/plain")

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "unsupported_file_type"


def test_invalid_file_signature_is_rejected(client):
    response = post_file(client, b"this is not a png", "prescription.png", "image/png")

    assert response.status_code == 415
    assert response.json()["error"]["code"] == "invalid_file_signature"


def test_jpeg_is_accepted_for_extraction(client):
    with respx.mock(assert_all_called=True) as mock:
        mock.post(OCR_URL).mock(
            return_value=Response(
                200,
                json={
                    "ParsedResults": [{"FileParseExitCode": 1, "ParsedText": "Aspirin 75 mg"}],
                    "OCRExitCode": 1,
                    "IsErroredOnProcessing": False,
                },
            )
        )
        response = post_file(client, JPEG_BYTES, "scan.jpeg", "image/jpeg")

    assert response.status_code == 200
    assert response.json()["text"] == "Aspirin 75 mg"


def test_empty_file_is_rejected(client):
    response = post_file(client, b"", "prescription.png", "image/png")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "empty_file"


def test_oversized_file_is_rejected(client):
    oversized = b"\x89PNG\r\n\x1a\n" + b"0" * (1024 * 1024)

    response = post_file(client, oversized, "prescription.png", "image/png")

    assert response.status_code == 413
    assert response.json()["error"]["code"] == "file_too_large"
    assert "1 MB" in response.json()["error"]["message"]


def test_missing_api_key_returns_503_without_crashing(unconfigured_client, valid_png):
    response = post_file(unconfigured_client, valid_png, "prescription.png", "image/png")

    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "ocr_not_configured"
    assert "OCR_SPACE_API_KEY" in body["error"]["message"]


def test_missing_api_key_never_calls_provider(unconfigured_client, valid_png):
    with respx.mock(assert_all_called=False) as mock:
        route = mock.post(OCR_URL)
        response = post_file(unconfigured_client, valid_png, "prescription.png", "image/png")

    assert response.status_code == 503
    assert not route.called


def test_provider_errors_do_not_leak_api_key(client, valid_png):
    secret = "sk-live-super-secret-value"
    client.app.dependency_overrides[get_settings] = lambda: build_settings(ocr_space_api_key=secret)

    with respx.mock(assert_all_called=True) as mock:
        mock.post(OCR_URL).mock(return_value=Response(500, json={"ErrorMessage": secret}))
        response = post_file(client, valid_png, "prescription.png", "image/png")

    assert response.status_code == 502
    assert secret not in response.text
    assert TEST_API_KEY not in response.text


def test_api_error_keeps_a_safe_message():
    error = ApiError(400, "example", "A safe message")

    assert error.status_code == 400
    assert error.code == "example"
    assert error.message == "A safe message"
    assert error.status_phrase == "Bad Request"
