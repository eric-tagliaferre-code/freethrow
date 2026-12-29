-- One row per loss, with what happens if the losing team makes every free throw.
select
    m.season,
    m.game_date,
    m.game_id,
    m.team,
    m.opponent,
    m.points,
    m.points - m.margin as opponent_points,
    -m.margin as lost_by,
    m.ft_made,
    m.ft_attempted,
    m.ft_missed,
    case
        when f.win_probability = 1 then 'win'
        when f.tie_probability = 1 then 'tie'
        else 'loss'
    end as perfect_result
from {{ ref('int_matchups') }} m
join {{ ref('fct_scenario_games') }} f using (game_id, team_id)
where not m.is_win
    and f.scenario = 'perfect'
    and f.who_improves = 'one_team'
