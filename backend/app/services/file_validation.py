"""Upload validation that does not trust filename or declared content type.

Files are read fully into memory (with a hard size cap) and never written to
disk. Validation combines extension, declared MIME type, and magic bytes.
"""

from dataclasses import dataclass
from pathlib import Path

from fastapi import UploadFile

from app.core.errors import ApiError

CHUNK_SIZE = 64 * 1024

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
JPEG_SIGNATURE = b"\xff\xd8\xff"
PDF_SIGNATURE = b"%PDF-"


@dataclass(frozen=True)
class FileRules:
    mime_type: str
    signature: bytes
    provider_filetype: str


# OCR.space also supports GIF/TIFF/BMP, but MediGuard intentionally accepts only
# the formats most commonly produced by phone cameras and scanners.
ALLOWED_TYPES: dict[str, FileRules] = {
    ".png": FileRules("image/png", PNG_SIGNATURE, "PNG"),
    ".jpg": FileRules("image/jpeg", JPEG_SIGNATURE, "JPG"),
    ".jpeg": FileRules("image/jpeg", JPEG_SIGNATURE, "JPG"),
    ".pdf": FileRules("application/pdf", PDF_SIGNATURE, "PDF"),
}

SUPPORTED_LABEL = "PNG, JPG, JPEG, or PDF"


@dataclass(frozen=True)
class ValidatedUpload:
    content: bytes
    filename: str
    content_type: str
    provider_filetype: str


def _normalize_content_type(value: str | None) -> str:
    return (value or "").split(";", 1)[0].strip().lower()


async def read_validated_upload(
    upload: UploadFile,
    *,
    max_bytes: int,
    max_size_mb: int,
) -> ValidatedUpload:
    """Validate an upload and return its bytes, or raise a safe ``ApiError``."""

    filename = Path(upload.filename or "").name
    suffix = Path(filename).suffix.lower()

    rules = ALLOWED_TYPES.get(suffix)
    if rules is None:
        raise ApiError(
            415,
            "unsupported_file_type",
            f"Unsupported file type. Upload a {SUPPORTED_LABEL} file.",
        )

    declared_type = _normalize_content_type(upload.content_type)
    if declared_type != rules.mime_type:
        raise ApiError(
            415,
            "unsupported_file_type",
            "The file's declared content type does not match its extension. "
            f"Upload a valid {SUPPORTED_LABEL} file.",
        )

    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise ApiError(
                413,
                "file_too_large",
                f"File exceeds the {max_size_mb} MB upload limit.",
            )
        chunks.append(chunk)

    content = b"".join(chunks)

    if not content:
        raise ApiError(400, "empty_file", "The uploaded file is empty.")

    if not content.startswith(rules.signature):
        raise ApiError(
            415,
            "invalid_file_signature",
            "The file content does not match its extension. Upload a valid, unmodified "
            f"{SUPPORTED_LABEL} file.",
        )

    return ValidatedUpload(
        content=content,
        filename=filename,
        content_type=rules.mime_type,
        provider_filetype=rules.provider_filetype,
    )
