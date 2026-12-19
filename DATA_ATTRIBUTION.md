# Data Sources, Attribution & Licensing

## Overview

## Public auction list

The modern and legends auction pools use the public factual fields published at
[MegaAuction’s player list](https://megaauction.in/player-list), including names,
roles, countries, base prices, sets and the listed match, run and wicket totals.
The source describes modern totals as league careers or selected recent T20
records and legends totals as combined T20 records. These totals appear separately
from the detailed Cricsheet profiles, whose coverage can differ. The list does
not provide ball-by-ball splits or a reuse license. New profiles have estimated
gameplay ratings and unknown details remain unavailable.

VITBPL Auction separates **historical player statistics** from **derived gameplay ratings** so that simulations remain transparent, auditable, and updatable without rewriting the match engine.

## Verified Cricsheet Ball-by-Ball Dataset Imported

- **Source**: [Cricsheet](https://cricsheet.org/) open ball-by-ball cricket match data (via CC BY 3.0 Hugging Face mirror `jeyasuryaur/cricket-data-by-cricsheet`, covering matches through April 2026).
- **License**: [Creative Commons Attribution 3.0 Unported (CC BY 3.0)](https://creativecommons.org/licenses/by/3.0/)
- **Attribution Notice**:
  > Data sourced from Cricsheet (www.cricsheet.org), licensed under CC BY 3.0.
- **Coverage**: 1,175 IPL match files, 320 international T20 files and 695 Syed Mushtaq Ali Trophy files from the public mirror.
- **Profiles**: 449 IPL profiles, 2 international T20 fallback profiles and 17 domestic T20 fallback profiles.
- **Remaining gaps**: 57 profiles have no matched records in these archives. Their gameplay ratings remain estimates. Historical statistics are left unavailable when no records are matched.
- **Player matching**: [Cricsheet People Register](https://cricsheet.org/register/) identifiers and curated name variants are used to connect profiles to match records.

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

The VITBPL Auction interface is independent of the IPL. Franchise logos are provided for identification and belong to their respective owners. Player portraits and their attribution are documented below.
# Franchise logos

Franchise logo images in `public/team-logos/` were sourced from the IPL image
collection at https://documents.iplt20.com/ipl/ . Logos belong to their respective
franchise owners and are used for identification in this fan-made simulator.
The game is independent and is not endorsed by the IPL or its franchises.
Review trademark and image permissions before public or commercial distribution.

# Player portraits

Portrait credits are recorded in `public/player-portraits/credits.json` and linked
in player details. Sources include Wikimedia Commons, ESPNcricinfo, IPL profiles
and other cricket publications. Wikimedia entries include their individual
licenses. Other entries retain source rights and may require permission before
public or commercial distribution. Players without a photo use a labeled
illustration. Review each source page for its terms.

Import scripts live in `scripts/import-player-portraits.py`,
`scripts/import-squad-portraits.py`, `scripts/import-ipl-profile-portraits.py` and
`scripts/import-searched-portraits.py`. The last script requires Pillow.

Run `npx tsx scripts/link-player-portraits.ts` after importing portraits to link
credited images to matching players in the modern and legends auction pools.
The public MegaAuction player list did not expose player portraits during review.

