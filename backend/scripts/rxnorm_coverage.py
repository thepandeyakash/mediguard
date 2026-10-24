"""Fixed-list RxNorm coverage check (live network; not part of automated tests).

Documented input list (defined before running):

Generics (15):
  Amoxicillin, Paracetamol, Ibuprofen, Aspirin, Warfarin, Metformin,
  Atorvastatin, Omeprazole, Losartan, Amlodipine, Levothyroxine, Sertraline,
  Gabapentin, Azithromycin, Clopidogrel

Indian brand names (10):
  Crocin, Dolo 650, Pan 40, Augmentin, Combiflam, Calpol 650, Zerodol-P,
  Voveran, Taxim-O, Sumo

The script reports actual RxNorm outcomes and whether the resolved ingredient
has an exact name in the loaded local DDInter list. It does not guess mappings.
"""

from __future__ import annotations

import asyncio
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import get_settings  # noqa: E402
from app.services.ddinter import get_dataset  # noqa: E402
from app.services.medicine_names import lookup_name  # noqa: E402
from app.services.rxnorm import RxNormClient, RxNormResolution  # noqa: E402

GENERICS = [
    "Amoxicillin",
    "Paracetamol",
    "Ibuprofen",
    "Aspirin",
    "Warfarin",
    "Metformin",
    "Atorvastatin",
    "Omeprazole",
    "Losartan",
    "Amlodipine",
    "Levothyroxine",
    "Sertraline",
    "Gabapentin",
    "Azithromycin",
    "Clopidogrel",
]

BRANDS = [
    "Crocin",
    "Dolo 650",
    "Pan 40",
    "Augmentin",
    "Combiflam",
    "Calpol 650",
    "Zerodol-P",
    "Voveran",
    "Taxim-O",
    "Sumo",
]


def classify(result: RxNormResolution, exact_count: int) -> str:
    if result.status == "failed":
        return "API failure"
    if result.status == "ambiguous":
        return "Ambiguous"
    if result.status == "unresolved":
        return "Unresolved"
    if exact_count == 1:
        return "Confident + DDInter exact"
    if exact_count > 1:
        return "Confident + DDInter ambiguous"
    return "Confident, no DDInter exact name"


async def main() -> int:
    settings = get_settings()
    dataset = get_dataset(settings.ddinter_data_dir)
    print(
        f"DDInter local index: {dataset.stats.unique_drugs} names, "
        f"{dataset.stats.unique_pairs} pairs, "
        f"{len(dataset.stats.files_loaded)}/{dataset.stats.files_expected} files"
    )
    print()

    counts: Counter[str] = Counter()
    rows: list[tuple[str, str, str, str, str, str, str]] = []

    async with RxNormClient(settings) as client:
        for category, names in (("generic", GENERICS), ("brand", BRANDS)):
            for name in names:
                lookup = lookup_name(name)
                result = await client.resolve(lookup)
                exact = dataset.find_exact(result.canonical_name) if result.canonical_name else ()
                outcome = classify(result, len(exact))
                counts[outcome] += 1
                rows.append(
                    (
                        category,
                        name,
                        lookup,
                        outcome,
                        result.rxcui or "-",
                        result.canonical_name
                        or (", ".join(result.ingredient_names) if result.ingredient_names else "-"),
                        result.reason,
                    )
                )
                await asyncio.sleep(0.25)

    header = (
        f"{'category':8}  {'input':14}  {'lookup':14}  {'outcome':32}  "
        f"{'rxcui':8}  {'ingredient':24}  reason"
    )
    print(header)
    print("-" * len(header))
    for row in rows:
        print(
            f"{row[0]:8}  {row[1]:14}  {row[2]:14}  {row[3]:32}  {row[4]:8}  {row[5]:24}  {row[6]}"
        )

    total = len(GENERICS) + len(BRANDS)
    confident = counts["Confident + DDInter exact"]
    print()
    print(f"Inputs: {total} (15 generics, 10 brands)")
    for outcome in sorted(counts):
        print(f"  {outcome}: {counts[outcome]}")
    print(f"Confident RxNorm ingredient match: {confident}/{total} ({confident / total:.1%})")
    print(
        "Confident RxNorm ingredient + exact local DDInter name: "
        f"{counts['Confident + DDInter exact']}/{total} "
        f"({counts['Confident + DDInter exact'] / total:.1%})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
