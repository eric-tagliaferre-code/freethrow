# What if an NBA team made more free throws?

How many more games would a team win over a season if it shot better from the line?

    NBA API  ->  data/raw/*.parquet  ->  data/nba.duckdb  ->  dbt models + tests  ->  results/*.csv
                                                                                      ->  docs/ (web page)

## See it

Open `docs/index.html` in a browser. It needs no server or build step, and the
pipeline refreshes its data (`docs/data.js`).

## Run it

Set up once, in PowerShell:

    python -m venv .venv
    .venv\Scripts\python -m pip install -r requirements.txt

Then:

    .venv\Scripts\python pipeline.py             # fetch the latest games and rebuild
    .venv\Scripts\python pipeline.py --offline   # rebuild from the last download

The pipeline stops, without exporting, if any dbt test fails.

## Daily updates

`.github/workflows/daily.yml` runs on GitHub every morning, so no computer needs
to be on. It fetches new games, runs every test, saves the data and publishes
`docs/`. If anything fails, the published page stays as it was.

If NBA.com can't be reached, `espn.py` supplies the same numbers from ESPN.

Each new season: add it to `SEASONS` in `pipeline.py` and to the accepted values
in `dbt/models/staging/staging.yml`.

## Results

- `results/mart_team_seasons.csv`: extra wins per team, season and scenario
- `results/mart_league_summary.csv`: how often losses change across the league

`who_improves` matters: `one_team` means only that team shoots better, and
`both_teams` means its opponents do too. `extra_wins_per_82` scales a partial
season to 82 games, so early in a season it is noisy.

## Scenarios

Defined in `dbt/seeds/scenarios.csv`. Add a row to test another one.

- `plus_5`: 5 percentage points better
- `league_best`: match that season's best team (to date, if in progress)
- `perfect`: make every free throw

## Method

- Regular season only, with the same free throw attempts as in the real games.
- Each missed free throw gets the same chance of becoming a make, set so the
  team's season percentage is expected to reach the target. The odds of a new
  result are exact (binomial), not simulated.
- A tie after the change counts as half a win.

## Limits

- The rest of the game is assumed to stay the same. Really, a make also removes
  a possible offensive rebound, and a changed score changes late-game fouling and
  strategy.
- It uses the final score, including overtime, so it does not model games that
  would have ended in regulation.

`historic/` is the previous version, kept for reference. It contains a MongoDB
login, so it is ignored by git.
