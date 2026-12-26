-- Points earned by playing, and finishing places. The free stake currency is shown to players as "coins".
ALTER TABLE users ADD COLUMN score bigint NOT NULL DEFAULT 0;
ALTER TABLE match_players ADD COLUMN score int NOT NULL DEFAULT 0;
ALTER TABLE match_players ADD COLUMN place int CHECK (place BETWEEN 1 AND 4);
ALTER TABLE matches ADD COLUMN counted boolean NOT NULL DEFAULT false;
UPDATE matches SET counted = true WHERE kind IN ('ranked','tournament','room');
-- Work out the points for games already played, from their move logs.
UPDATE match_players p SET score = s.n FROM (
  SELECT match_id, (data->>'seat')::int AS seat,
    sum(CASE WHEN (data->>'from')::int >= 0 THEN (data->>'to')::int - (data->>'from')::int ELSE 0 END
      + 20 * jsonb_array_length(data->'captured') + CASE WHEN (data->>'to')::int = 56 THEN 50 ELSE 0 END)::int AS n
  FROM match_events WHERE data->>'t' = 'move' GROUP BY 1, 2) s
WHERE s.match_id = p.match_id AND s.seat = p.seat;
UPDATE match_players p SET place = CASE WHEN p.seat = m.winner_seat THEN 1 ELSE 2 END FROM matches m
WHERE m.id = p.match_id AND m.status = 'finished' AND (SELECT count(*) FROM match_players x WHERE x.match_id = m.id) = 2;
UPDATE users u SET score = s.n FROM (SELECT p.user_id, sum(p.score) AS n FROM match_players p JOIN matches m ON m.id = p.match_id AND m.status = 'finished' GROUP BY 1) s WHERE s.user_id = u.id;
