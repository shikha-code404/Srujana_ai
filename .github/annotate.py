"""Publish a log file as a GitHub Actions annotation, readable from the run summary.

usage: annotate.py <notice|error> <title> <file>
"""

import sys
from pathlib import Path

LIMIT = 3500  # GitHub truncates long annotation messages

level, title, path = sys.argv[1:4]
file = Path(path)
text = file.read_text(errors="replace") if file.exists() else "(no output)"
# Keep the end of the log, in chunks; GitHub shows at most 10 annotations per step.
chunks = []
while text and len(chunks) < 9:
    chunks.insert(0, text[-LIMIT:])
    text = text[:-LIMIT]
for number, chunk in enumerate(chunks, start=1):
    message = chunk.replace("%", "%25").replace("\r", "").replace("\n", "%0A")
    print(f"::{level} title={title} {number}/{len(chunks)}::{message}")
