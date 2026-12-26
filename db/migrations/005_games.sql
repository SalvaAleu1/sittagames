-- More games. Ludo points change to 2 for a hit, 10 for a token home, and 4-3-2-1 style points for places.
ALTER TABLE rooms ADD COLUMN game text NOT NULL DEFAULT 'ludo' CHECK (game IN ('ludo','dominoes'));
ALTER TABLE matches ADD COLUMN game text NOT NULL DEFAULT 'ludo' CHECK (game IN ('ludo','dominoes'));
CREATE INDEX matches_game_finished ON matches (game, finished_at) WHERE status = 'finished';
UPDATE match_players p SET score = coalesce(s.n, 0) + CASE WHEN p.place IS NULL OR x.out THEN 0 ELSE x.players - p.place + 1 END
FROM (SELECT m.id, q.seat, (SELECT count(*) FROM match_players z WHERE z.match_id = m.id)::int AS players,
        EXISTS (SELECT 1 FROM match_events e WHERE e.match_id = m.id AND e.data->>'t' = 'out' AND (e.data->>'seat')::int = q.seat)
          OR (m.end_reason = 'resigned' AND q.seat <> m.winner_seat AND m.kind = 'ranked') AS out
      FROM matches m JOIN match_players q ON q.match_id = m.id) x
LEFT JOIN (SELECT match_id, (data->>'seat')::int AS seat, sum(2 * jsonb_array_length(data->'captured') + CASE WHEN (data->>'to')::int = 56 THEN 10 ELSE 0 END)::int AS n
      FROM match_events WHERE data->>'t' = 'move' GROUP BY 1, 2) s ON s.match_id = x.id AND s.seat = x.seat
WHERE x.id = p.match_id AND x.seat = p.seat;
UPDATE users u SET score = coalesce((SELECT sum(p.score) FROM match_players p JOIN matches m ON m.id = p.match_id AND m.status = 'finished' WHERE p.user_id = u.id), 0);
