-- Making more free throws alone can't turn a win into a loss.
select * from {{ ref('fct_scenario_games') }}
where who_improves = 'one_team' and is_win and abs(expected_wins - 1) > 1e-9
