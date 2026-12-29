-- NBA.com regular season ids start with 002. Guards the old preseason/playoff leak.
select * from {{ ref('stg_team_games') }}
where source is distinct from 'espn' and game_id not like '002%'
