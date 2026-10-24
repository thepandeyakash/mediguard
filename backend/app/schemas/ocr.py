"""OCR endpoint schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class OcrExtractResponse(BaseModel):
    """Result of a successful OCR.space text extraction.

    ``lines`` contains non-empty, stripped lines. It is a convenience only:
    lines are not classified as medicines and have not been medically verified.
    """

    status: Literal["success"] = "success"
    text: str
    lines: list[str]
    page_count: int = Field(ge=0)
    failed_page_count: int = Field(ge=0, default=0)
    processing_time_ms: int | None = None
    provider: Literal["ocr.space"] = "ocr.space"
    warning: str | None = None
