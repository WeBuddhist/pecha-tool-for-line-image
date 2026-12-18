-- Load the Dzogchen-2 batch (Marieke's OCR_batch1) into the HTR tool database.
-- Run from this folder:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f load_tasks.sql
--
-- Tasks go in as state 'transcribing' with no transcriber, so the app hands
-- them to the Dzogchen group's transcriber (Jessica) when she opens the tool.
-- format must be 'page': the dashboard's CSV upload leaves it at 'line'.
-- Stops (and changes nothing) if any id or image url is already in the table.

BEGIN;

CREATE TEMP TABLE staging (
  id text,
  group_id int,
  batch_id text,
  url text,
  inference_transcript text
) ON COMMIT DROP;

\copy staging FROM 'tasks.csv' WITH (FORMAT csv, HEADER true)

DO $$
DECLARE clashes int;
BEGIN
  IF (SELECT name FROM "Group" WHERE id = 6) IS DISTINCT FROM 'Dzogchen' THEN
    RAISE EXCEPTION 'Group 6 is not Dzogchen';
  END IF;
  SELECT count(*) INTO clashes FROM staging s
    WHERE EXISTS (SELECT 1 FROM "Task" t WHERE t.id = s.id OR t.url = s.url);
  IF clashes > 0 THEN
    RAISE EXCEPTION '% task ids or urls are already in the database', clashes;
  END IF;
END $$;

INSERT INTO "Task" (id, group_id, batch_id, url, format, state, inference_transcript)
SELECT id, group_id, batch_id, url, 'page'::"Format", 'transcribing'::"State", coalesce(inference_transcript, '')
FROM staging;

SELECT batch_id, state, format, count(*) FROM "Task" WHERE group_id = 6 GROUP BY 1, 2, 3 ORDER BY 1;

COMMIT;
