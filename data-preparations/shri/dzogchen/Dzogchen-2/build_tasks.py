"""Build HTR tool task rows for the Dzogchen-2 batch (Marieke's OCR_batch1).

Input:  pdf/<work>-<vol>_img<A>-<B>.pdf                 page images, one image per PDF page
        txt/<work>-<vol>_img<A>-<B>_bdrc_ocr_<date>.txt  BDRC OCR app output, pages split by \f
Output: pages/<work>-<vol>_img<N>.jpg   one JPG per page, to upload to S3
        tasks.csv                       one row per page, loaded by load_tasks.sql

Each PDF page holds one embedded image, extracted at its original size with
pdfimages (poppler) and saved as JPG. OCR page i goes with image A + i.

A text can start on the page where the previous text ends (e.g. img4-8 and
img8-11). Such a page gets one task only, and the script stops if the two OCR
files disagree about that page's text.

The script stops before writing anything if a PDF's page count, the OCR file's
page count and the img range in the file name do not all agree.

Usage: python3 -I build_tasks.py
"""

import csv
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PDF_DIR = os.path.join(HERE, "pdf")
TXT_DIR = os.path.join(HERE, "txt")
PAGES_DIR = os.path.join(HERE, "pages")
OUT = os.path.join(HERE, "tasks.csv")

GROUP_ID = 6  # Dzogchen
BATCH_ID = "Dzogchen-2"
URL_PREFIX = "https://s3.amazonaws.com/monlam.ai.ocr/Marieke/Dzogchen/Dzogchen-2/"

PDF_NAME = re.compile(r"^(W\w+-v\d+)_img(\d+)-(\d+)\.pdf$")
TXT_NAME = re.compile(r"^(W\w+-v\d+_img\d+-\d+)_bdrc_ocr_[\d-]+\.txt$")


def split_pages(path):
    # Empty pages are kept so page numbering never shifts.
    with open(path, encoding="utf-8-sig") as f:
        text = f.read().replace("\r\n", "\n")
    return [page.strip("\n").rstrip() for page in text.split("\f")]


def pdf_page_count(path):
    out = subprocess.run(["pdfinfo", path], capture_output=True, text=True, check=True).stdout
    return int(re.search(r"^Pages:\s+(\d+)", out, re.M).group(1))


def extract_images(pdf, stem, start, count):
    """Write pages/<stem>_img<N>.jpg for every page of the PDF."""
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdfimages", "-j", "-png", pdf, os.path.join(tmp, "p")], check=True)
        found = sorted(os.listdir(tmp))
        if len(found) != count:
            raise SystemExit(f"{pdf}: expected {count} embedded images, found {len(found)}")
        for i, name in enumerate(found):
            src = os.path.join(tmp, name)
            dst = os.path.join(PAGES_DIR, f"{stem}_img{start + i}.jpg")
            if name.endswith(".jpg"):
                shutil.copyfile(src, dst)  # keep the original JPEG bytes
            else:
                subprocess.run(["magick", src, "-quality", "92", dst], check=True)


def main():
    ocr_files = {}
    for name in os.listdir(TXT_DIR):
        m = TXT_NAME.match(name)
        if m:
            ocr_files[m.group(1)] = os.path.join(TXT_DIR, name)

    texts, problems = [], []
    for name in sorted(os.listdir(PDF_DIR)):
        m = PDF_NAME.match(name)
        if not m:
            print("skipping unrecognised file:", name)
            continue
        stem, start, end = m.group(1), int(m.group(2)), int(m.group(3))
        key = name[:-4]
        expected = end - start + 1
        pdf = os.path.join(PDF_DIR, name)
        if key not in ocr_files:
            problems.append(f"{key}: no OCR file in txt/")
            continue
        pages = split_pages(ocr_files[key])
        n_pdf = pdf_page_count(pdf)
        if not (n_pdf == len(pages) == expected):
            problems.append(f"{key}: name says {expected} pages, PDF has {n_pdf}, OCR has {len(pages)}")
            continue
        texts.append((stem, start, expected, pdf, pages))

    rows, seen = [], {}
    for stem, start, count, pdf, pages in texts:
        for i, text in enumerate(pages):
            image = f"{stem}_img{start + i}"
            if image in seen:
                if seen[image] != text:
                    problems.append(f"{image}: two OCR files give different text for this page")
                continue
            seen[image] = text
            rows.append(
                {
                    "id": image,
                    "group_id": GROUP_ID,
                    "batch_id": BATCH_ID,
                    "url": URL_PREFIX + image + ".jpg",
                    "inference_transcript": text,
                }
            )

    if problems:
        print("Not writing anything because:")
        for p in problems:
            print(" -", p)
        sys.exit(1)

    os.makedirs(PAGES_DIR, exist_ok=True)
    for stem, start, count, pdf, pages in texts:
        extract_images(pdf, stem, start, count)
        print(f"{os.path.basename(pdf)}: {count} pages ok")

    with open(OUT, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"\n{sum(t[2] for t in texts)} OCR pages, {len(rows)} unique page images")
    print(f"wrote {len(rows)} rows to {OUT}")


if __name__ == "__main__":
    main()
