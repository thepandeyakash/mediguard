"""OCR extraction route."""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.schemas.ocr import OcrExtractResponse
from app.services.file_validation import read_validated_upload
from app.services.ocr_space import OcrSpaceClient

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ocr", tags=["ocr"])


@router.post(
    "/extract",
    response_model=OcrExtractResponse,
    summary="Extract text from a prescription image or PDF",
    responses={
        400: {"description": "Missing or empty file"},
        413: {"description": "File exceeds the configured upload limit"},
        415: {"description": "Unsupported type or invalid file signature"},
        422: {"description": "No readable text was extracted"},
        502: {"description": "OCR provider error or malformed provider response"},
        503: {"description": "OCR is not configured or provider rate-limited"},
        504: {"description": "OCR provider timeout"},
    },
)
async def extract_prescription_text(
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile | None, File(description="PNG, JPG, JPEG, or PDF")] = None,
) -> OcrExtractResponse:
    # Configuration is checked first: without a key, no file is ever transmitted.
    if not settings.ocr_configured:
        raise ApiError(
            503,
            "ocr_not_configured",
            "OCR is not configured on this server. Set OCR_SPACE_API_KEY and restart the backend.",
        )

    if file is None or not file.filename:
        raise ApiError(
            400,
            "missing_file",
            "No file was supplied. Attach a PNG, JPG, JPEG, or PDF prescription file.",
        )

    try:
        upload = await read_validated_upload(
            file,
            max_bytes=settings.max_upload_bytes,
            max_size_mb=settings.max_upload_size_mb,
        )
    finally:
        # Release the in-memory spooled file promptly, including on validation errors.
        await file.close()

    client = OcrSpaceClient(settings)
    result = await client.extract_text(upload)

    return OcrExtractResponse(
        text=result.text,
        lines=result.lines,
        page_count=result.page_count,
        failed_page_count=result.failed_page_count,
        processing_time_ms=result.processing_time_ms,
        warning=result.warning,
    )
