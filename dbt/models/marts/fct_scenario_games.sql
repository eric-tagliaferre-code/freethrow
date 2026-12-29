-- One row per team game, scenario and who_improves, with the new result odds.
with opponent_extra as (
    select game_id, team_id, scenario, 'both_teams' as who_improves, extra_points, probability
    from {{ ref('int_extra_points') }}
    union all
    select distinct game_id, team_id, scenario, 'one_team', 0, 1.0
    from {{ ref('int_extra_points') }}
),

outcomes as (
    select
        g.game_id,
        g.team_id,
        t.scenario,
        o.who_improves,
        g.margin + t.extra_points - o.extra_points as new_margin,
        t.probability * o.probability as probability
    from {{ ref('int_matchups') }} g
    join {{ ref('int_extra_points') }} t
        on g.game_id = t.game_id and g.team_id = t.team_id
    join opponent_extra o
        on g.game_id = o.game_id
        and g.opponent_id = o.team_id
        and t.scenario = o.scenario
),

odds as (
    select
        game_id,
        team_id,
        scenario,
        who_improves,
        sum(probability) as total_probability,
        coalesce(sum(probability) filter (new_margin > 0), 0) as win_probability,
        coalesce(sum(probability) filter (new_margin = 0), 0) as tie_probability
    from outcomes
    group by all
)

select
    g.season, g.game_id, g.game_date, g.team_id, g.team, g.opponent,
    g.is_win, g.margin, g.ft_made, g.ft_attempted, g.ft_missed,
    o.scenario, o.who_improves,
    o.total_probability, o.win_probability, o.tie_probability,
    -- A tie goes to overtime, treated as a coin flip.
    o.win_probability + 0.5 * o.tie_probability as expected_wins
from odds o
join {{ ref('int_matchups') }} g using (game_id, team_id)
