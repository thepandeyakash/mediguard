# DDInter data (Stage 2 preparation)

Place the downloaded DDInter CSV files here:

- `ddinter_downloads_code_A.csv`
- `ddinter_downloads_code_B.csv`
- `ddinter_downloads_code_D.csv`
- `ddinter_downloads_code_H.csv`
- `ddinter_downloads_code_L.csv`
- `ddinter_downloads_code_P.csv`
- `ddinter_downloads_code_R.csv`
- `ddinter_downloads_code_V.csv`

## Stage 1 status

The CSV files are **not read, parsed, validated, or used** by Stage 1. Their
column names and severity vocabularies are intentionally not assumed here. The
application runs normally without these files. Interaction lookup and severity
classification belong to Stage 2.

## Licensing and attribution

The authoritative DDInter terms (https://ddinter.scbdd.com/terms/, checked
2026-10-24) state that the data is made available under the **Creative Commons
Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)**
license, for personal, non-commercial, informational, or scholarly use.
Redistribution and commercial use therefore need careful review.

For that reason the CSV files are kept **local only** and ignored by Git
(`data/ddinter/*.csv` in the root `.gitignore`). Before committing or
redistributing them:

1. Re-check the current official DDInter terms and download page.
2. Confirm the intended use is non-commercial and that attribution and
   share-alike obligations can be met.
3. Keep the required attribution visible in the app and documentation if the
   data is used.

Suggested citation when the data is used:

> DDInter: an online drug–drug interaction database towards improving clinical
> decision-making and patient safety. Nucleic Acids Research (2022).
> https://doi.org/10.1093/nar/gkab866

## Limitations

DDInter is a research database. It is not guaranteed to be complete or
error-free, and the absence of a listed interaction does not mean no
interaction exists. It must not be presented as a substitute for clinical
judgment or as a medical device.
