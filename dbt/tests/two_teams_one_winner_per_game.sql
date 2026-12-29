select game_id
from {{ ref('stg_team_games') }}
group by game_id
having count(*) <> 2 or count(distinct team_id) <> 2 or count(*) filter (is_win) <> 1
