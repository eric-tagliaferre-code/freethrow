select * from {{ ref('int_team_scenarios') }}
where miss_conversion_rate is null or miss_conversion_rate not between 0 and 1
