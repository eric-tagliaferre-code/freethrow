-- League view: how often losses change, and what a typical team gains.
with games as (
    select
        season,
        scenario,
        who_improves,
        count(*) filter (not is_win) as losses,
        max(game_date) as through_date,
        sum(win_probability) filter (not is_win) as losses_to_wins,
        sum(tie_probability) filter (not is_win) as losses_to_ties,
        (sum(expected_wins) - count(*) filter (is_win)) * 82 / count(*) as avg_extra_wins_per_82
    from {{ ref('fct_scenario_games') }}
    group by all
)

select
    season,
    scenario,
    who_improves,
    through_date,
    losses as games,
    round(losses_to_wins, 1) as losses_to_wins,
    round(losses_to_ties, 1) as losses_to_ties,
    round(100 * losses_to_wins / losses, 1) as pct_losses_to_wins,
    -- Always zero when both teams improve: one team's gain is the other's loss.
    round(avg_extra_wins_per_82, 2) + 0 as avg_extra_wins_per_82
from games
