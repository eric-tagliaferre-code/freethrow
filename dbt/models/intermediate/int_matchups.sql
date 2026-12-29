-- Each team game alongside its opponent. margin is negative for a loss.
select
    t.*,
    o.team_id as opponent_id,
    o.team as opponent,
    t.points - o.points as margin
from {{ ref('stg_team_games') }} t
join {{ ref('stg_team_games') }} o
    on t.game_id = o.game_id
    and t.team_id <> o.team_id
