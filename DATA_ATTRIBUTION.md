# Data Sources, Attribution & Licensing

## Overview

CricPremier Auction & Tournament Simulator separates **historical player statistics** from **derived gameplay ratings** so that simulations remain transparent, auditable, and updatable without rewriting the match engine.

## Verified Cricsheet Ball-by-Ball Dataset Imported

- **Source**: [Cricsheet](https://cricsheet.org/) open ball-by-ball cricket match data (via CC BY 3.0 Hugging Face mirror `jeyasuryaur/cricket-data-by-cricsheet`, covering matches through April 2026).
- **License**: [Creative Commons Attribution 3.0 Unported (CC BY 3.0)](https://creativecommons.org/licenses/by/3.0/)
- **Attribution Notice**:
  > Data sourced from Cricsheet (www.cricsheet.org), licensed under CC BY 3.0.
- **Coverage**: **1,175 IPL match JSON files** (2008–early 2026, including IPL 2023, 2024, 2025, and the 6 opening IPL 2026 matches published up to April 2026).
- **Verified Profiles Populated**: **345 / 525** profiles (212 Modern IPL + 133 All-Time Legends).
- **Remaining Gaps**: **180** profiles (uncapped domestic prospects, overseas reserves without IPL appearances in the imported archive, or classic pre-IPL legends such as Viv Richards, Wasim Akram, and Curtly Ambrose) remain explicitly marked `Missing` for historical numbers and `(EST)` for derived gameplay ratings rather than fabricated.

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
# Franchise logos

Franchise logo images in `public/team-logos/` were sourced from the IPL image
collection at https://documents.iplt20.com/ipl/ . Logos belong to their respective
franchise owners and are used for identification in this fan-made simulator.
The game is independent and is not endorsed by the IPL or its franchises.
Review trademark and image permissions before public or commercial distribution.

