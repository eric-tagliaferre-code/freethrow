select season, count(distinct game_id) as games
from {{ ref('stg_team_games') }}
where season = '2025-26'
group by season
having count(distinct game_id) <> 1230
