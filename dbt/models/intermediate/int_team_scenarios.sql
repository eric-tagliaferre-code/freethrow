-- Each team's target FT% per scenario, and the chance that any one of its
-- misses becomes a make so that its season FT% is expected to reach the target.
with team_seasons as (
    select season, team_id, sum(ft_made) / sum(ft_attempted) as ft_pct
    from {{ ref('stg_team_games') }}
    group by all
),

targets as (
    select
        t.*,
        s.scenario,
        s.scenario_label,
        greatest(t.ft_pct, case s.lever
            when 'add' then least(t.ft_pct + s.lever_value, 1)
            when 'set' then s.lever_value
            when 'best' then max(t.ft_pct) over (partition by t.season, s.scenario)
        end) as target_ft_pct
    from team_seasons t
    cross join {{ ref('scenarios') }} s
)

select *, (target_ft_pct - ft_pct) / (1 - ft_pct) as miss_conversion_rate
from targets
