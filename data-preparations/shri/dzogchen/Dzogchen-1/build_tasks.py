"""Build HTR tool task rows for the Dzogchen-1 batch.

Input:  txt/<pdf>_bdrc_ocr_<date>.txt and txt/<pdf>_bdrc_ocr_<date>_corrected.txt
        pages/<work>-<vol>_img<N>.jpg  (already uploaded to S3)
Output: tasks.csv, one row per page image, loaded by load_tasks.sql

The BDRC OCR app separates pages with a form feed (\f), so each file is split
on \f and page i is paired with image (start + i). The script stops if the
page count of any file does not equal the PDF's page count.

Usage: python3 -I build_tasks.py
"""

import csv
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TXT_DIR = os.path.join(HERE, "txt")
PAGES_DIR = os.path.join(HERE, "pages")
OUT = os.path.join(HERE, "tasks.csv")

GROUP_ID = 6  # Dzogchen
BATCH_ID = "Dzogchen-1"
URL_PREFIX = "https://s3.amazonaws.com/monlam.ai.ocr/Marieke/Dzogchen/Dzogchen-1/"

NAME = re.compile(r"^(W\w+-v\d+)_img(\d+)-(\d+)_bdrc_ocr_[\d-]+(_corrected)?\.txt$")


def split_pages(path):
    # The BDRC app ends each page with a form feed (\f). Empty pages are kept
    # so page numbering never shifts.
    with open(path, encoding="utf-8-sig") as f:
        text = f.read().replace("\r\n", "\n")
    return [page.strip("\n").rstrip() for page in text.split("\f")]


def main():
    files = {}
    for name in sorted(os.listdir(TXT_DIR)):
        m = NAME.match(name)
        if not m:
            print("skipping unrecognised file:", name)
            continue
        stem, start, end, corrected = m.group(1), int(m.group(2)), int(m.group(3)), m.group(4)
        entry = files.setdefault((stem, start, end), {})
        entry["corrected" if corrected else "ocr"] = os.path.join(TXT_DIR, name)

    rows, problems = [], []
    for (stem, start, end), paths in sorted(files.items()):
        expected = end - start + 1
        if set(paths) != {"ocr", "corrected"}:
            problems.append(f"{stem}: missing {({'ocr', 'corrected'} - set(paths))}")
            continue
        ocr = split_pages(paths["ocr"])
        fixed = split_pages(paths["corrected"])
        if len(ocr) != expected or len(fixed) != expected:
            problems.append(
                f"{stem}: PDF has {expected} pages, OCR has {len(ocr)} blocks, "
                f"corrected has {len(fixed)} blocks"
            )
            continue
        for i in range(expected):
            image = f"{stem}_img{start + i}"
            if not os.path.exists(os.path.join(PAGES_DIR, image + ".jpg")):
                problems.append(f"{image}.jpg not found in pages/")
            rows.append(
                {
                    "id": image,
                    "group_id": GROUP_ID,
                    "batch_id": BATCH_ID,
                    "url": URL_PREFIX + image + ".jpg",
                    "inference_transcript": ocr[i],
                    "transcript": fixed[i],
                }
            )
        print(f"{stem}: {expected} pages ok")

    if problems:
        print("\nNot writing tasks.csv because:")
        for p in problems:
            print(" -", p)
        sys.exit(1)

    with open(OUT, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"\nwrote {len(rows)} rows to {OUT}")


if __name__ == "__main__":
    main()
