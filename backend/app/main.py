"""MediGuard FastAPI application.

Stage 1 exposes health checking and OCR.space text extraction only. No
drug-interaction analysis, AI medical reasoning, or treatment guidance exists.
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import __version__
from app.api.analysis import router as analysis_router
from app.api.health import router as health_router
from app.api.ocr import router as ocr_router
from app.core.config import get_settings
from app.core.errors import ApiError

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    if not settings.ocr_configured:
        logger.warning(
            "OCR is not configured: OCR_SPACE_API_KEY is missing. "
            "The API will start normally and reject OCR requests with HTTP 503."
        )
    yield


def _error_payload(code: str, message: str) -> dict[str, dict[str, str]]:
    return {"error": {"code": code, "message": message}}


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="MediGuard API",
        description=(
            "Research prototype API. Provides OCR text extraction and exact-name "
            "drug-interaction lookups against a local, partial DDInter bulk dataset. "
            "It does not provide clinical advice or validated decision support."
        ),
        version=__version__,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(ApiError)
    async def handle_api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(exc.code, exc.message),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _: Request,
        __: RequestValidationError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content=_error_payload(
                "invalid_request",
                "The request could not be processed. Check the submitted values and try again.",
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        message = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload("http_error", message),
        )

    app.include_router(health_router)
    app.include_router(ocr_router)
    app.include_router(analysis_router)
    return app


app = create_app()
