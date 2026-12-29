select * from {{ ref('int_matchups') }}
where margin = 0 or is_win <> (margin > 0) or ft_missed < 0
