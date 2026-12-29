select * from {{ ref('fct_scenario_games') }} where abs(total_probability - 1) > 1e-9
