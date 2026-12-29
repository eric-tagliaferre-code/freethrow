-- Every team game appears exactly once per scenario and who_improves.
with expected as (
    select g.game_id, g.team_id, s.scenario, w.who_improves
    from {{ ref('stg_team_games') }} g
    cross join {{ ref('scenarios') }} s
    cross join (values ('one_team'), ('both_teams')) w(who_improves)
)
select game_id, team_id, scenario, who_improves, count(f.season) as n
from expected
left join {{ ref('fct_scenario_games') }} f using (game_id, team_id, scenario, who_improves)
group by all
having count(f.season) <> 1
