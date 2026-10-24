"""Conservative medicine-name normalization used for matching only.

Display names are never rewritten. Two transformations are provided:

- ``normalize_name`` collapses whitespace and case-folds for exact comparison.
- ``lookup_name`` additionally removes obvious dosage-strength tokens (for
  example ``500 mg``) before an external name lookup.

Dosage-form words and every other token are preserved. Removing a strength
token from ``Crocin 500 mg`` does not establish the medicine's ingredient; it
only avoids failing a lookup because of a strength suffix.
"""

from __future__ import annotations

import re

_WHITESPACE = re.compile(r"\s+")
_STRENGTH = re.compile(
    r"(?<![\w.])\d+(?:[.,]\d+)?\s*(?:mg|mcg|ug|µg|g|ml|l|iu|units?|%)(?![\w])",
    re.IGNORECASE,
)
_TRAILING_SEPARATORS = re.compile(r"^[\s,;.\-]+|[\s,;.\-]+$")


def normalize_name(value: str) -> str:
    """Return the comparison key for a medicine name.

    Only case and whitespace are normalized. No token is removed.
    """

    return _WHITESPACE.sub(" ", value.strip()).casefold()


def lookup_name(value: str) -> str:
    """Return a conservative external-lookup form of a medicine name.

    Removes whitespace-normalized dosage strengths with explicit units. Bare
    numbers (for example the ``40`` in ``Pan 40``) are preserved because they
    can be part of a brand name.
    """

    cleaned = _WHITESPACE.sub(" ", value.strip())
    without_strengths = _WHITESPACE.sub(" ", _STRENGTH.sub(" ", cleaned)).strip()
    without_strengths = _TRAILING_SEPARATORS.sub("", without_strengths)
    return without_strengths or cleaned
