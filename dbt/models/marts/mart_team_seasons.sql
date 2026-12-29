-- The main answer: extra wins per team, season and scenario.
select
    g.season,
    g.scenario,
    g.who_improves,
    g.team,
    count(*) as games,
    count(*) filter (g.is_win) as wins,
    round(any_value(s.ft_pct), 4) as ft_pct,
    round(any_value(s.target_ft_pct), 4) as target_ft_pct,
    round(coalesce(sum(g.win_probability) filter (not g.is_win), 0), 2) as losses_to_wins,
    round(coalesce(sum(g.tie_probability) filter (not g.is_win), 0), 2) as losses_to_ties,
    round(sum(g.expected_wins) - count(*) filter (g.is_win), 2) + 0 as extra_wins,
    round((sum(g.expected_wins) - count(*) filter (g.is_win)) * 82 / count(*), 2) + 0 as extra_wins_per_82
from {{ ref('fct_scenario_games') }} g
join {{ ref('int_team_scenarios') }} s using (season, team_id, scenario)
group by all
