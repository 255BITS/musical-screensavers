import importlib.util
import math
from pathlib import Path

spec = importlib.util.spec_from_file_location("sleeper", Path(__file__).with_name("sleeper.py"))
sleeper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sleeper)


def draw(pen):
    # The same sun, awake and singing.
    sleeper.frame(pen)
    for s in (-1, 1):
        eye = [(0.64 * s, 0.1), (0.4 * s, 0.24), (0.17 * s, 0.1), (0.4 * s, -0.02)]
        pen.shape(eye, 0, 0.045)
        pen.dot(0.4 * s, 0.11, 0.075)
    mouth = [(0.2 * math.cos(q), -0.52 + 0.2 * math.sin(q)) for q in [i * math.tau / 12 for i in range(12)]]
    pen.shape(mouth, 0, 0.08)
