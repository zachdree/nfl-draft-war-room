#!/usr/bin/env bash
# Download the free public data sources into .cache/ (used by scripts/build_data.py).
# ESPN college box scores/rosters/teams/schedules: SportsDataverse releases (CC BY 4.0)
# Draft picks + combine: nflverse releases
set -euo pipefail
SEASON="${SEASON:-2026}"
SDV=https://github.com/sportsdataverse/sportsdataverse-data/releases/download
NFLV=https://github.com/nflverse/nflverse-data/releases/download
mkdir -p .cache
get() { curl -fsSL --retry 3 -o ".cache/$2" "$1"; echo "ok $2"; }
for y in $(seq 2016 "$SEASON"); do get "$SDV/espn_cfb_player_box/player_box_$y.parquet" "player_box_$y.parquet"; done
get "$SDV/espn_cfb_rosters/cfb_rosters_$SEASON.parquet" "cfb_rosters_2026.parquet"
get "$SDV/espn_cfb_teams/cfb_teams_2025.parquet" "teams_2025.parquet"
get "$SDV/espn_cfb_teams/cfb_teams_$SEASON.parquet" "teams_2026.parquet"
get "$SDV/cfb_schedules/cfb_schedules_$SEASON.parquet" "sched26b.parquet"
get "$NFLV/draft_picks/draft_picks.csv" "draft_picks.csv"
get "$NFLV/combine/combine.csv" "combine.csv"
cp data/board_2027.csv .cache/board_2027.csv
