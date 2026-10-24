import httpx
import respx
from httpx import Response

from tests.conftest import TEST_API_KEY, ocr_success_payload

OCR_URL = "https://api.ocr.space/parse/image"


def post_png(client, content: bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16):
    return client.post(
        "/ocr/extract",
        files={"file": ("prescription.png", content, "image/png")},
    )


@respx.mock
def test_successful_ocr_returns_text_and_lines(client):
    route = respx.post(OCR_URL).mock(
        return_value=Response(
            200,
            json=ocr_success_payload("Amoxicillin 500 mg\n\nParacetamol 650 mg\n"),
        )
    )

    response = post_png(client)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    assert body["provider"] == "ocr.space"
    assert body["text"] == "Amoxicillin 500 mg\n\nParacetamol 650 mg"
    assert body["lines"] == ["Amoxicillin 500 mg", "Paracetamol 650 mg"]
    assert body["page_count"] == 1
    assert body["failed_page_count"] == 0
    assert body["processing_time_ms"] == 1234

    provider_request = route.calls[0].request
    assert provider_request.headers["apikey"] == TEST_API_KEY
    assert TEST_API_KEY not in str(provider_request.url)


@respx.mock
def test_partial_pages_return_a_warning(client):
    payload = {
        "ParsedResults": [
            {"FileParseExitCode": 1, "ParsedText": "Metformin 500 mg"},
            {"FileParseExitCode": -10, "ParsedText": None},
        ],
        "OCRExitCode": 2,
        "IsErroredOnProcessing": False,
    }
    respx.post(OCR_URL).mock(return_value=Response(200, json=payload))

    response = post_png(client)

    assert response.status_code == 200
    body = response.json()
    assert body["failed_page_count"] == 1
    assert body["page_count"] == 2
    assert body["warning"]


@respx.mock
def test_provider_processing_error_is_mapped_to_502(client):
    payload = {
        "ParsedResults": [],
        "OCRExitCode": 3,
        "IsErroredOnProcessing": True,
        "ErrorMessage": "internal provider detail that should not reach the client",
        "ErrorDetails": "stack-like detail",
    }
    respx.post(OCR_URL).mock(return_value=Response(200, json=payload))

    response = post_png(client)

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "ocr_provider_error"
    assert "internal provider detail" not in response.text
    assert "stack-like detail" not in response.text


@respx.mock
def test_provider_http_error_is_mapped_to_502(client):
    respx.post(OCR_URL).mock(return_value=Response(500, text="provider exploded"))

    response = post_png(client)

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "ocr_provider_error"
    assert "provider exploded" not in response.text


@respx.mock
def test_provider_timeout_is_mapped_to_504(client):
    respx.post(OCR_URL).mock(side_effect=httpx.TimeoutException("timed out"))

    response = post_png(client)

    assert response.status_code == 504
    assert response.json()["error"]["code"] == "ocr_timeout"


@respx.mock
def test_provider_connection_error_is_mapped_to_502(client):
    respx.post(OCR_URL).mock(side_effect=httpx.ConnectError("connection refused"))

    response = post_png(client)

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "ocr_unavailable"


@respx.mock
def test_empty_ocr_text_is_a_clear_422(client):
    respx.post(OCR_URL).mock(return_value=Response(200, json=ocr_success_payload("   \n \n")))

    response = post_png(client)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "ocr_no_text"


@respx.mock
def test_malformed_json_response_is_handled(client):
    respx.post(OCR_URL).mock(return_value=Response(200, content=b"<html>not json</html>"))

    response = post_png(client)

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "ocr_invalid_response"


@respx.mock
def test_unexpected_json_shape_is_handled(client):
    respx.post(OCR_URL).mock(return_value=Response(200, json={"ParsedResults": "nope"}))

    response = post_png(client)

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "ocr_invalid_response"


@respx.mock
def test_invalid_provider_pages_are_ignored(client):
    payload = {
        "ParsedResults": ["not-a-page", {"FileParseExitCode": 1, "ParsedText": "Ibuprofen"}],
        "OCRExitCode": 2,
        "IsErroredOnProcessing": False,
    }
    respx.post(OCR_URL).mock(return_value=Response(200, json=payload))

    response = post_png(client)

    assert response.status_code == 200
    assert response.json()["text"] == "Ibuprofen"
    assert response.json()["failed_page_count"] == 1
