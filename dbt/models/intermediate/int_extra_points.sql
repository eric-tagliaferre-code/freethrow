-- Exact odds of k extra points per team game and scenario: Binomial(misses, rate).
with draws as (
    select
        g.game_id,
        g.team_id,
        s.scenario,
        g.ft_missed as n,
        s.miss_conversion_rate as p,
        unnest(range(g.ft_missed + 1)) as k
    from {{ ref('stg_team_games') }} g
    join {{ ref('int_team_scenarios') }} s using (season, team_id)
),

odds as (
    select
        game_id,
        team_id,
        scenario,
        k as extra_points,
        round(exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1)))
            * pow(p, k) * pow(1 - p, n - k) as probability
    from draws
)

select * from odds where probability > 0
