-- One row per team per completed regular season game.
select
    SEASON as season,
    SOURCE as source,
    GAME_ID as game_id,
    cast(GAME_DATE as date) as game_date,
    TEAM_ID as team_id,
    TEAM_ABBREVIATION as team,
    TEAM_NAME as team_name,
    WL = 'W' as is_win,
    PTS as points,
    FTM as ft_made,
    FTA as ft_attempted,
    FTA - FTM as ft_missed
from {{ source('raw', 'team_games') }}
where WL is not null
