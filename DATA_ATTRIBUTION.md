# Data Sources, Attribution & Licensing

## Overview

CricPremier Auction & Tournament Simulator separates **historical player statistics** from **derived gameplay ratings** so that simulations remain transparent, auditable, and updatable without rewriting the match engine.

## Starter Dataset Attribution

- **Included Starter Files**:
  - `data/players-2023-2025.json` — Curated starter roster of modern IPL players active across TATA IPL 2023–2025.
  - `data/legends.json` — Curated starter roster of All-Time IPL & T20 Legends.
  - `data/venues.json` — Major IPL venues with pitch/boundary/dew calibration profiles.
- **Transparency Policy**:
  - Where verified ball-by-ball phase splits (Powerplay, Middle Overs, Death Overs) or matchup splits (vs Pace, vs Spin, vs Left-Hand, vs Right-Hand) are not included in the offline starter dataset, those fields are explicitly stored as `null` (`Missing Data`) rather than fabricated.
  - All gameplay ratings (`derivedRatings`) are explicitly flagged with `isEstimated: true` and `ratingSource` labels in both the JSON schema and the in-game Player Database & Player Detail views.

## Cricsheet Ball-by-Ball Data Import

This project includes a built-in **Cricsheet JSON Importer** (`scripts/import-cricsheet.ts` and the in-browser JSON Import tool in the Player Database view):

- **Source**: [Cricsheet](https://cricsheet.org/) provides open ball-by-ball cricket match data in JSON/YAML/CSV format under the Open Data Commons Attribution / Cricsheet terms.
- **Attribution Notice (when importing Cricsheet files)**:
  > Match data sourced from Cricsheet (https://cricsheet.org/).
- **What the Importer Computes**:
  - Exact matches, innings, runs, balls faced, batting average, strike rate, fifties, hundreds, highest score
  - Exact wickets, balls bowled, runs conceded, economy rate, bowling average, bowling strike rate, best bowling figures
  - Exact phase splits: Powerplay (overs 1–6), Middle (overs 7–15), Death (overs 16–20)
  - Exact matchup splits: vs Left-hand batters / vs Right-hand batters (when batter metadata is present)
  - Automatically updates `historicalStats` and recalibrates `derivedRatings` with `dataProvenance.status = "cricsheet-imported"`.

## Original Branding

All franchise icons in `src/client/components/TeamBadge.tsx`, UI themes, and game branding ("CricPremier") are original works created for this simulator. No official third-party trademarked logos or proprietary player photographs are bundled; players are represented with styled initials badges and team colorways.
