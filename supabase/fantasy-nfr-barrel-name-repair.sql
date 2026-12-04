-- One-time repair of the existing fantasy league's saved barrel racers.
-- Run the entire file in Supabase SQL Editor. No schema migration is required.
-- Uses explicit standing IDs verified against the corrected 2026 WPRA feed.
-- Keeps saved pick IDs, teams, prices, ranks, ownership and lock state intact.
-- Safe to run again: an already repaired roster is not rewritten.
BEGIN;

-- Serialize against concurrent team saves before reading the latest state.
SELECT id FROM public.fantasy_nfr_leagues WHERE id = 'nfr-2026' FOR UPDATE;

WITH corrections(saved_id, contestant_id, correct_name) AS (
  VALUES
    ('1120261', 93941, 'Hayle Gibson-Stillwell'),
    ('1120262', 74769, 'Emily Beisel'),
    ('1120263', 74344, 'Carlee Otero'),
    ('1120264', 73883, 'Kassie Mowry'),
    ('1120265', 92197, 'Hailey Kinsel'),
    ('1120266', 73958, 'Michelle Alley'),
    ('1120267', 100998, 'Tayla Moeykens'),
    ('1120268', 73781, 'Megan McLeod-Sprague'),
    ('1120269', 73667, 'Lisa Lockhart'),
    ('11202610', 103082, 'Sydney Graham'),
    ('11202611', 75108, 'Katelyn Scott'),
    ('11202612', 110182, 'Makenzie Mayes'),
    ('11202613', 74016, 'Kathy Grimes'),
    ('11202614', 74027, 'Andrea Busby'),
    ('11202615', 100772, 'Tricia Aldridge')
), repaired AS (
  SELECT league.id,
    jsonb_agg(
      CASE WHEN c.saved_id IS NOT NULL
        AND (q.value->>'contestantId' IS NULL OR q.value->>'contestantId' = c.contestant_id::text)
      THEN jsonb_set(
        jsonb_set(q.value, '{name}', to_jsonb(c.correct_name)),
        '{contestantId}', to_jsonb(c.contestant_id)
      ) ELSE q.value END
      ORDER BY q.ordinality
    ) AS roster
  FROM public.fantasy_nfr_leagues AS league
  CROSS JOIN LATERAL jsonb_array_elements(league.state->'roster') WITH ORDINALITY AS q(value, ordinality)
  LEFT JOIN corrections AS c ON q.value->>'event' = 'GB' AND q.value->>'id' = c.saved_id
  WHERE league.id = 'nfr-2026'
  GROUP BY league.id
)
UPDATE public.fantasy_nfr_leagues AS league
SET state = jsonb_set(league.state, '{roster}', repaired.roster),
    revision = league.revision + 1,
    updated_at = now()
FROM repaired
WHERE league.id = repaired.id
  AND league.state->'roster' IS DISTINCT FROM repaired.roster
RETURNING league.id, league.revision;

-- Verify the saved names and scoring IDs. Expect fifteen barrel racers.
SELECT q.value->>'id' AS saved_pick_id,
       q.value->>'name' AS corrected_name,
       q.value->>'contestantId' AS scoring_contestant_id
FROM public.fantasy_nfr_leagues AS league
CROSS JOIN LATERAL jsonb_array_elements(league.state->'roster') WITH ORDINALITY AS q(value, ordinality)
WHERE league.id = 'nfr-2026' AND q.value->>'event' = 'GB'
ORDER BY q.ordinality;

COMMIT;
