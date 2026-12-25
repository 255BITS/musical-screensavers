"""Fetch the plates the leaps are read from (Muybridge, Wellcome Collection),
keeping only works whose images carry the Public Domain Mark.

    python -I training/gait/leap_fetch.py OUT

OUT gets NUMBER.jpg and plates.json, as fetch.py leaves them.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import fetch  # noqa: E402

# horses over a hurdle, a deer, a cat bounding, a hound at the gallop
fetch.WANTED = [639, 640, 642, 691, 720, 709]
fetch.QUERIES = ("muybridge horse jumps hurdle", "muybridge jumping", "muybridge deer", "muybridge cat", "muybridge dog")
fetch.main(sys.argv[1])
