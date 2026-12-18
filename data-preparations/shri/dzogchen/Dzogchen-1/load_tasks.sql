-- Load the Dzogchen-1 batch into the HTR tool database.
-- Run from this folder:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f load_tasks.sql
-- Adds tasks only; existing ids are left untouched (ON CONFLICT DO NOTHING).

BEGIN;

CREATE TEMP TABLE staging (
  id text,
  group_id int,
  batch_id text,
  url text,
  inference_transcript text,
  transcript text
) ON COMMIT DROP;

\copy staging FROM 'tasks.csv' WITH (FORMAT csv, HEADER true)

-- Stop if the group is not the Dzogchen group.
DO $$
BEGIN
  IF (SELECT name FROM "Group" WHERE id = 6) IS DISTINCT FROM 'Dzogchen' THEN
    RAISE EXCEPTION 'Group 6 is not Dzogchen';
  END IF;
END $$;

INSERT INTO "Task" (
  id, group_id, batch_id, url, format, state,
  inference_transcript, transcript, submitted_at
)
SELECT
  id, group_id, batch_id, url, 'page'::"Format", 'submitted'::"State",
  inference_transcript, transcript, now()
FROM staging
ON CONFLICT (id) DO NOTHING;

SELECT state, format, count(*) FROM "Task" WHERE batch_id = 'Dzogchen-1' GROUP BY 1, 2;

COMMIT;
