-- The page's two charts use different marts. They must tell the same story.
with games as (
    select
        season,
        team,
        count(*) as losses,
        count(*) filter (perfect_result = 'win') as wins_gained,
        count(*) filter (perfect_result = 'tie') as ties_gained
    from {{ ref('mart_losses') }}
    group by all
)
select *
from {{ ref('mart_team_seasons') }} t
left join games g using (season, team)
where t.scenario = 'perfect'
    and t.who_improves = 'one_team'
    and (coalesce(g.losses, 0) <> t.games - t.wins
        or coalesce(g.wins_gained, 0) <> t.losses_to_wins
        or coalesce(g.ties_gained, 0) <> t.losses_to_ties)
