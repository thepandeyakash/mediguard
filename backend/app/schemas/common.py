"""Shared API schema types."""

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    code: str = Field(description="Stable machine-readable error code.")
    message: str = Field(description="Safe, human-readable explanation.")


class ErrorResponse(BaseModel):
    error: ErrorDetail
