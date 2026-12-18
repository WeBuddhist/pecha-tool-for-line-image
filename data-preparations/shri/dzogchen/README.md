# Dzogchen page-correction data (Shri project)

Marieke Meelen's team (Cambridge) corrects BDRC OCR of Dzogchen texts in the
**HTR tool** (htr.pecha.tools). That is this repo on the `htr` branch, deployed
on Render as the service `htr`. It is not the `line-image` service.

This folder records every batch loaded for them: which texts, where the files
went, and the scripts used. The page images and texts are not in git. They live
on S3 and in the database, and the source files are in Marieke's Google Drive.

## Where things live

| What | Where |
|---|---|
| Source list | Marieke's Google Sheet `shri-sources`. Each row is one witness of a text. The `OCR_batch` column says which batch it is in. `Link_to_GDrive_images` is a PDF of the pages and `eTextfiles.txt` is the BDRC OCR output. |
| Page images | Public S3 bucket `monlam.ai.ocr`, folder `Marieke/Dzogchen/<batch id>/`. One JPG per page, named `<work>-<vol>_img<N>.jpg`. |
| Tasks | HTR tool Postgres, table `"Task"`. Group 6 = `Dzogchen`. One row per page, `format = 'page'`. |
| Corrector | The Dzogchen group has one TRANSCRIBER account (user id 31), the team's RA. |

## Batches

| Marieke's name (sheet `OCR_batch`) | HTR `batch_id` | Texts | Page tasks | Loaded as | Loaded on | Folder |
|---|---|---|---|---|---|---|
| `OCR_batch0` | `Dzogchen-1` | 5 | 66 | `submitted`: the RA corrected these outside the tool, so `transcript` holds the corrected text and `inference_transcript` the OCR | 2026-11-30 | [Dzogchen-1/](Dzogchen-1/) |
| `OCR_batch1` | `Dzogchen-2` | 16 | 128 | `transcribing`, unassigned: OCR only, waiting for the RA to correct | 2026-12-18 | [Dzogchen-2/](Dzogchen-2/) |

The numbering is off by one: Marieke counts from batch0 and the tool counts from
1. Use the table above, or `texts.csv` in each folder, to go between them. Each
`texts.csv` has one row per text: the sheet row, title, catalog id, the file
name used, page count, and the first and last task id.

Dzogchen-2 notes:
- Three texts start on the page where the previous text ends:
  `W23702-v87_img8`, `W1KG13126-v87_img9` and `W21519-v2_img78`. The two OCR
  files give the same text for each of these pages, so each shared page is one
  task. That is why 131 OCR pages became 128 tasks.
- For sheet rows 17 and 25 the sheet's catalog id is `W22704`, but the
  downloaded files are the `W2KG5015` scan.
- A few pages have almost no OCR even though they are full of text, so the RA
  types them from scratch. `W22704-v84_img295` has an illustration in the middle
  and empty OCR. `W1KG13126-v87_img9` is faint red print with 5 characters of
  OCR.

## How a batch is loaded

1. **Download** both Drive files for every sheet row in the batch into
   `<batch>/pdf/` and `<batch>/txt/`. The files open only with an account that
   Marieke shared them with. The BDRC app names them `<work>-<vol>_img<A>-<B>.pdf`
   and `..._bdrc_ocr_<date>.txt`.
2. **Build**: `python3 -I build_tasks.py`. This splits each OCR file on form
   feeds (`\f`, one per page) and pairs page i with image `A + i`. It extracts
   each PDF page's image at original size into `pages/`, and writes `tasks.csv`.
   It refuses to write anything if the PDF page count, the OCR page count and
   the `img<A>-<B>` range do not all agree. Needs poppler (`pdfinfo`,
   `pdfimages`) and ImageMagick.
3. **Upload images**:
   `aws s3 sync pages/ s3://monlam.ai.ocr/Marieke/Dzogchen/<batch>/ --profile monlam_ai_ocr --content-type image/jpeg`.
   Use the `monlam_ai_ocr` profile, not the default one.
4. **Load tasks**: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f load_tasks.sql`.
   Load through SQL, not the dashboard's CSV upload. The dashboard leaves
   `format` at `line`, but these tasks are whole pages. The Dzogchen-2 script
   stops if any id or image URL already exists.
   From a laptop, use the external host of the Render database: add
   `.oregon-postgres.render.com` to the `dpg-...-a` host and add
   `sslmode=require`.

Tasks in state `transcribing` with no transcriber are handed out one batch at a
time, lowest batch number first, when the RA opens the tool. Keep batch ids as
`Dzogchen-<n>`. The tool's batch-ordering query takes the number from the
batch id and breaks on names with an `a` in them (e.g. `Dzogchen-batch1`).

## Next batch

Copy `Dzogchen-2/`, change `BATCH_ID` and `URL_PREFIX` in `build_tasks.py` and
the batch id in `load_tasks.sql` to `Dzogchen-3`, then add a row to the
Batches table and a `texts.csv`.
