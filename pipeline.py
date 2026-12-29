"""NBA API (ESPN as backup) -> DuckDB -> dbt -> results/*.csv and docs/data.js

python pipeline.py              fetch the latest games and rebuild everything
python pipeline.py --offline    rebuild from the last download
"""

import argparse
import json
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb

import espn

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "raw"
DB = ROOT / "data" / "nba.duckdb"
DBT = ROOT / "dbt"
RESULTS = ROOT / "results"
PAGE = ROOT / "docs"

SEASONS = ["2025-26", "2026-27"]
GAMES_PER_SEASON = 1230
EXPORTS = ["mart_league_summary", "mart_team_seasons"]


def fetch_from_nba(season, attempts=3):
    """One row per team per regular season game."""
    from nba_api.stats.endpoints import leaguegamefinder

    for attempt in range(1, attempts + 1):
        try:
            df = leaguegamefinder.LeagueGameFinder(
                season_nullable=season,
                season_type_nullable="Regular Season",
                league_id_nullable="00",
                player_or_team_abbreviation="T",
                timeout=45,
            ).get_data_frames()[0]
            if df.empty:
                raise ValueError("the API returned no games")
            return df.assign(SEASON=season, SOURCE="nba")
        except Exception as error:
            if attempt == attempts:
                raise RuntimeError(f"Could not fetch {season}: {error}") from error
            time.sleep(5 * attempt)


def fetch_season(season):
    try:
        return fetch_from_nba(season)
    except RuntimeError as nba_error:
        print(f"{nba_error}\nUsing ESPN instead.", flush=True)
        try:
            return espn.fetch_season(season)
        except Exception as espn_error:
            raise RuntimeError(f"Both sources failed for {season}. ESPN: {espn_error!r}") from espn_error


def raw_path(season):
    return RAW / f"team_games_{season}.parquet"


def saved_games(season):
    if not raw_path(season).exists():
        return 0
    with duckdb.connect() as con:
        return con.execute(
            "select count(distinct GAME_ID) from read_parquet(?)", [raw_path(season).as_posix()]
        ).fetchone()[0]


def extract(seasons):
    # A finished season never changes, so only download it once.
    saved = {season: saved_games(season) for season in seasons}
    needed = [season for season in seasons if saved[season] < GAMES_PER_SEASON]

    # Fetch everything before writing, so a failure leaves the last download intact.
    with ThreadPoolExecutor(max_workers=2) as pool:
        frames = dict(zip(needed, pool.map(fetch_season, needed)))
    for season, df in frames.items():
        if df["GAME_ID"].nunique() < saved[season]:
            raise RuntimeError(f"{season} came back with fewer games than last time. Keeping the saved data.")

    RAW.mkdir(parents=True, exist_ok=True)
    with duckdb.connect() as con:
        for season, df in frames.items():
            con.register("season_games", df)
            con.execute(
                f"copy (from season_games order by GAME_DATE, GAME_ID, TEAM_ID) "
                f"to '{raw_path(season).as_posix()}' (format parquet)"
            )
            con.unregister("season_games")
            print(
                f"Fetched {season} from {df['SOURCE'].iloc[0]}: "
                f"{df['GAME_ID'].nunique()} games, through {df['GAME_DATE'].max()}",
                flush=True,
            )


def load(seasons):
    files = [raw_path(season) for season in seasons]
    missing = [f.name for f in files if not f.exists()]
    if missing:
        raise RuntimeError(f"Missing {missing}. Run without --offline first.")
    with duckdb.connect(str(DB)) as con:
        con.execute("create schema if not exists raw")
        con.execute(
            "create or replace table raw.team_games as "
            "select * from read_parquet($files, union_by_name = true)",
            {"files": [f.as_posix() for f in files]},
        )


def transform():
    """Build the models and run every test. Stops the pipeline if any fail."""
    subprocess.run(
        [sys.executable, "-c", "from dbt.cli.main import cli; cli()", "build", "--profiles-dir", "."],
        cwd=DBT,
        check=True,
    )


def export():
    RESULTS.mkdir(exist_ok=True)
    with duckdb.connect(str(DB), read_only=True) as con:
        for table in EXPORTS:
            path = (RESULTS / f"{table}.csv").as_posix()
            con.execute(f"copy (from main.{table} order by all) to '{path}' (header)")
            print(f"Wrote results/{table}.csv")


def export_page():
    """Data for docs/index.html. A script, not JSON, so the page also opens from disk."""
    with duckdb.connect(str(DB), read_only=True) as con:
        def rows(sql, params=None):
            cursor = con.execute(sql, params or [])
            names = [column[0] for column in cursor.description]
            return [dict(zip(names, row)) for row in cursor.fetchall()]

        names = dict(con.execute("select distinct team, team_name from stg_team_games order by team").fetchall())
        seasons = {}
        for season in SEASONS:
            seasons[season] = {
                "through": con.execute(
                    "select max(game_date)::varchar from stg_team_games where season = ?", [season]
                ).fetchone()[0],
                "teams": rows(
                    """select team, any_value(games) as games, any_value(wins) as wins,
                              max(ft_pct) as ftPct,
                              max(extra_wins) filter (scenario = 'perfect') as perfect,
                              max(extra_wins) filter (scenario = 'plus_5') as plus5
                       from mart_team_seasons
                       where season = ? and who_improves = 'one_team'
                       group by team order by team""",
                    [season],
                ),
                "losses": rows(
                    """select game_date::varchar as date, team, opponent as opp, points as pts,
                              opponent_points as oppPts, lost_by as lostBy, ft_made as ftm,
                              ft_attempted as fta, ft_missed as missed, perfect_result as result
                       from mart_losses where season = ? order by game_date, game_id""",
                    [season],
                ),
            }
    data = json.dumps({"names": names, "seasons": seasons}, separators=(",", ":"))
    PAGE.mkdir(exist_ok=True)
    (PAGE / "data.js").write_text(f"window.FREETHROW={data};\n", encoding="utf-8")
    print("Wrote docs/data.js")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--offline", action="store_true", help="skip the API and reuse the last download")
    args = parser.parse_args()

    if not args.offline:
        extract(SEASONS)
    load(SEASONS)
    transform()
    export()
    export_page()


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(f"Pipeline stopped: {error}")
