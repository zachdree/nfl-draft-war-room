# Draft War Room · 2027 NFL Draft

Build your big board, compare prospects with real stats and style hexagons, and make shareable X cards.
By [@Zach_Engel98](https://x.com/Zach_Engel98).

**Live:** https://zachdree.github.io/nfl-draft-war-room/

## What's inside
- **599 prospects** in the 2027 class: consensus top 100 plus a deep pool of draft-eligible FBS players
- **Style hexagons**: each axis is a style name on top of one real stat (e.g. Alpha = share of team receiving yards)
- **Archetypes** from transparent percentile rules, **breakout year** (20/25/30% dominator)
- **Player pages**: career by season, 2026 game log, outlet ranks, closest historical comps
- **What happened to the comps**: 2017–26 Round 1–2 picks with NFL starter seasons and Pro Bowls
- **Card Studio**: Comp, Style, Hot Take and Top 10 cards at 1600×900 with share links that reopen the card

No subjective grades: every number is a real stat or a percentile of one.

## Data (all free)
| What | Source |
|---|---|
| College stats, rosters, schedules | ESPN via [SportsDataverse](https://github.com/sportsdataverse/sportsdataverse-data) releases (CC BY 4.0) |
| Draft results, NFL outcomes, combine | [nflverse](https://github.com/nflverse/nflverse-data) |
| Consensus board + ESPN/CBS/PFF/PFN/SI ranks | NFL Draft Buzz composite, hand-entered in `data/board_2027.csv` |

`.github/workflows/refresh-data.yml` rebuilds `public/data/warroom.json` every Tuesday and redeploys when anything changed.
To update the consensus board, edit `data/board_2027.csv` and run the workflow manually (Actions → Refresh prospect data → Run workflow).

## Develop
```bash
npm install
npm run dev            # http://localhost:5173/nfl-draft-war-room/
npm run build          # → dist/

# rebuild data locally
bash scripts/fetch_sources.sh
pip install pandas pyarrow
python3 -I scripts/build_data.py .cache/ public/data/warroom.json

# single-file version (data embedded) for Claude artifacts
python3 scripts/make_single_file.py   # → dist-single/DraftWarRoom.single.jsx
```
