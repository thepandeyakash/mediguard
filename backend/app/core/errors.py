"""Domain-level API errors with a predictable, non-sensitive response shape."""

from http import HTTPStatus


class ApiError(Exception):
    """An error that is safe to return to an API client.

    ``message`` must never contain secrets, provider configuration, stack
    traces, or uploaded prescription content.
    """

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message

    @property
    def status_phrase(self) -> str:
        try:
            return HTTPStatus(self.status_code).phrase
        except ValueError:
            return "Error"
