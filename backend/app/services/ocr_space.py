"""OCR.space integration.

Provider docs (verified for Stage 1):
- Endpoint: POST https://api.ocr.space/parse/image
- API key: sent in the ``apikey`` header
- Free tier: 1 MB file limit, 3 PDF pages
- Response: ``OCRExitCode`` + ``ParsedResults[].ParsedText``

No uploaded content or extracted text is logged. Provider error details are
never forwarded verbatim to clients.
"""

import logging

import httpx

from app.core.config import Settings
from app.core.errors import ApiError
from app.services.file_validation import ValidatedUpload

logger = logging.getLogger(__name__)

PARTIAL_PAGE_WARNING = (
    "Some pages could not be read by the OCR provider. Review the extracted text carefully."
)


class OcrResult:
    def __init__(
        self,
        *,
        text: str,
        page_count: int,
        failed_page_count: int,
        processing_time_ms: int | None,
        warning: str | None,
    ) -> None:
        self.text = text
        self.page_count = page_count
        self.failed_page_count = failed_page_count
        self.processing_time_ms = processing_time_ms
        self.warning = warning

    @property
    def lines(self) -> list[str]:
        return [line.strip() for line in self.text.splitlines() if line.strip()]


class OcrSpaceClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def is_configured(self) -> bool:
        return self._settings.ocr_configured

    async def extract_text(self, upload: ValidatedUpload) -> OcrResult:
        if self._settings.ocr_space_api_key is None:
            raise ApiError(
                503,
                "ocr_not_configured",
                "OCR is not configured on this server. Set OCR_SPACE_API_KEY and restart "
                "the backend.",
            )

        api_key = self._settings.ocr_space_api_key.get_secret_value()
        timeout_seconds = self._settings.ocr_timeout_seconds
        timeout = httpx.Timeout(
            timeout_seconds,
            connect=min(10.0, timeout_seconds),
        )

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(
                    self._settings.ocr_space_api_url,
                    headers={"apikey": api_key},
                    files={
                        "file": (upload.filename, upload.content, upload.content_type),
                    },
                    data={
                        "language": "auto",
                        "OCREngine": "2",
                        "isOverlayRequired": "false",
                        "filetype": upload.provider_filetype,
                    },
                )
        except httpx.TimeoutException as exc:
            logger.warning("OCR.space request timed out")
            raise ApiError(
                504,
                "ocr_timeout",
                "The OCR service did not respond in time. Please try again.",
            ) from exc
        except httpx.RequestError as exc:
            logger.warning("OCR.space request failed: %s", type(exc).__name__)
            raise ApiError(
                502,
                "ocr_unavailable",
                "Could not reach the OCR service. Please try again in a moment.",
            ) from exc

        self._raise_for_status(response)

        try:
            payload = response.json()
        except ValueError as exc:
            logger.warning("OCR.space returned a non-JSON response")
            raise ApiError(
                502,
                "ocr_invalid_response",
                "The OCR service returned an unexpected response. Please try again.",
            ) from exc

        return self._parse_payload(payload)

    @staticmethod
    def _raise_for_status(response: httpx.Response) -> None:
        if response.status_code < 400:
            return

        logger.warning("OCR.space returned HTTP %s", response.status_code)

        if response.status_code in (401, 403):
            raise ApiError(
                502,
                "ocr_provider_error",
                "The OCR service rejected the request. Verify that OCR_SPACE_API_KEY is valid.",
            )
        if response.status_code == 429:
            raise ApiError(
                503,
                "ocr_rate_limited",
                "The OCR service is rate-limiting requests right now. Please try again later.",
            )
        raise ApiError(
            502,
            "ocr_provider_error",
            "The OCR service rejected the request. Please check the file and try again.",
        )

    @staticmethod
    def _parse_payload(payload: object) -> OcrResult:
        if not isinstance(payload, dict):
            raise ApiError(
                502,
                "ocr_invalid_response",
                "The OCR service returned an unexpected response. Please try again.",
            )

        if payload.get("IsErroredOnProcessing") is True:
            logger.warning(
                "OCR.space reported a processing error (exit code %r)",
                payload.get("OCRExitCode"),
            )
            raise ApiError(
                502,
                "ocr_provider_error",
                "The OCR service could not process this file. Check that the document is a "
                "clear image or valid PDF and try again.",
            )

        parsed_results = payload.get("ParsedResults")
        if not isinstance(parsed_results, list) or not parsed_results:
            logger.warning(
                "OCR.space response lacked ParsedResults (exit code %r)",
                payload.get("OCRExitCode"),
            )
            raise ApiError(
                502,
                "ocr_invalid_response",
                "The OCR service returned an unexpected response. Please try again.",
            )

        texts: list[str] = []
        failed_pages = 0

        for page in parsed_results:
            if not isinstance(page, dict):
                failed_pages += 1
                continue

            exit_code = page.get("FileParseExitCode")
            page_text = page.get("ParsedText")

            # The provider returns exit codes as integers or numeric strings.
            if str(exit_code) == "1" and isinstance(page_text, str):
                texts.append(page_text.strip())
            else:
                failed_pages += 1

        combined = "\n".join(text for text in texts if text).strip()
        if not combined:
            raise ApiError(
                422,
                "ocr_no_text",
                "OCR completed but no readable text was found. Try a clearer image or enter "
                "medicine names manually.",
            )

        processing_time = _parse_processing_time(payload.get("ProcessingTimeInMilliseconds"))
        warning = PARTIAL_PAGE_WARNING if failed_pages else None

        return OcrResult(
            text=combined,
            page_count=len(parsed_results),
            failed_page_count=failed_pages,
            processing_time_ms=processing_time,
            warning=warning,
        )


def _parse_processing_time(value: object) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.strip().isdigit():
        return int(value)
    return None
