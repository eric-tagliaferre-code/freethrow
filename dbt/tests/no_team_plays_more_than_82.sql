-- Catches games that don't count, such as the NBA Cup final.
select season, team, count(*) as games
from {{ ref('stg_team_games') }}
group by all
having count(*) > 82
