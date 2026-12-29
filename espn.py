"""Backup source, used when NBA.com can't be reached (it often blocks cloud servers).

Returns the same columns the dbt models read from the NBA.com data.
"""

import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pandas as pd
from nba_api.stats.static import teams

URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?limit=100&dates="


def fetch_day(day, attempts=3):
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(f"{URL}{day:%Y%m%d}", timeout=20) as response:
                return day, json.load(response)["events"]
        except Exception:
            if attempt == attempts:
                raise
            time.sleep(3 * attempt)


def is_counted(event):
    """Finished regular season games. The NBA Cup final doesn't count in the standings."""
    game = event["competitions"][0]
    notes = " ".join(note.get("headline", "") for note in game.get("notes", [])).lower()
    cup_final = "cup" in notes and "championship" in notes
    return (
        event["season"].get("slug") == "regular-season"
        and game["status"]["type"]["completed"]
        and not cup_final
    )


def fetch_season(season):
    start = int(season[:4])
    last = min(date(start + 1, 4, 30), date.today())
    first = date(start, 10, 1)
    days = [first + timedelta(n) for n in range((last - first).days + 1)]
    nba_teams = {team["nickname"]: team for team in teams.get_teams()}

    rows = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for day, events in pool.map(fetch_day, days):
            for event in filter(is_counted, events):
                sides = event["competitions"][0]["competitors"]
                if any(side["team"]["name"] not in nba_teams for side in sides):
                    continue  # All-Star teams
                scores = [int(side["score"]) for side in sides]
                for side, points in zip(sides, scores):
                    stats = {s["name"]: s["displayValue"] for s in side["statistics"]}
                    team = nba_teams[side["team"]["name"]]
                    rows.append({
                        "SEASON": season,
                        "SOURCE": "espn",
                        "GAME_ID": f"espn-{event['id']}",
                        "GAME_DATE": day.isoformat(),
                        "TEAM_ID": team["id"],
                        "TEAM_ABBREVIATION": team["abbreviation"],
                        "TEAM_NAME": side["team"]["displayName"],
                        "WL": "W" if points == max(scores) else "L",
                        "PTS": points,
                        "FTM": int(stats["freeThrowsMade"]),
                        "FTA": int(stats["freeThrowsAttempted"]),
                    })
    if not rows:
        raise ValueError("ESPN returned no games")
    return pd.DataFrame(rows)
