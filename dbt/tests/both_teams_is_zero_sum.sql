select game_id, scenario
from {{ ref('fct_scenario_games') }}
where who_improves = 'both_teams'
group by all
having abs(sum(expected_wins) - 1) > 1e-9
