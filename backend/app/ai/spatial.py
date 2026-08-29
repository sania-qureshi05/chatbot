"""Low-level spatial-relationship helpers used by analyzer.py.

Kept separate from analyzer.py's tidiness-scoring logic so the geometry
primitives (overlap, distance, containment, relative position) can be
unit-tested and reused independently.
"""
from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Box:
    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def width(self) -> float:
        return max(0.0, self.x1 - self.x0)

    @property
    def height(self) -> float:
        return max(0.0, self.y1 - self.y0)

    @property
    def area(self) -> float:
        return self.width * self.height

    @property
    def center(self) -> tuple[float, float]:
        return (self.x0 + self.x1) / 2, (self.y0 + self.y1) / 2


def intersection_area(a: Box, b: Box) -> float:
    ix0, iy0 = max(a.x0, b.x0), max(a.y0, b.y0)
    ix1, iy1 = min(a.x1, b.x1), min(a.y1, b.y1)
    return max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)


def overlap_ratio(a: Box, b: Box) -> float:
    """Intersection area divided by the SMALLER box's area.

    Unlike IoU, this is high whenever the smaller box (e.g. a teacup) sits
    mostly within the larger one (e.g. a table), even if the table is much
    bigger than the teacup — which is exactly the "is this small object on
    that surface" question we need for tidiness checks.
    """
    inter = intersection_area(a, b)
    smaller_area = min(a.area, b.area)
    if smaller_area <= 0:
        return 0.0
    return inter / smaller_area


def center_distance(a: Box, b: Box) -> float:
    ax, ay = a.center
    bx, by = b.center
    return math.hypot(ax - bx, ay - by)


def normalized_center_distance(a: Box, b: Box, image_w: float, image_h: float) -> float:
    """center_distance divided by the image diagonal, so the result is
    roughly scale-invariant across image resolutions (0 = same center,
    ~1 = opposite corners)."""
    diagonal = math.hypot(image_w, image_h)
    if diagonal <= 0:
        return 1.0
    return center_distance(a, b) / diagonal


def is_inside(inner: Box, outer: Box, threshold: float = 0.6) -> bool:
    """True if `inner` sits mostly within `outer` (overlap_ratio >= threshold)."""
    return overlap_ratio(inner, outer) >= threshold


def is_near(
    a: Box, b: Box, image_w: float, image_h: float,
    distance_ratio_threshold: float = 0.25, min_overlap_ratio: float = 0.10,
) -> bool:
    """True if two boxes touch/overlap at all, or their centers are close
    relative to the image size."""
    if overlap_ratio(a, b) >= min_overlap_ratio:
        return True
    return normalized_center_distance(a, b, image_w, image_h) <= distance_ratio_threshold


def relative_position(a: Box, b: Box) -> str:
    """Qualitative description of where `a` sits relative to `b` — used in
    human-readable reasons shown to the user, not in the scoring logic."""
    if overlap_ratio(a, b) >= 0.5:
        return "overlapping"
    ax, ay = a.center
    bx, by = b.center
    dx, dy = ax - bx, ay - by
    if abs(dy) >= abs(dx):
        return "below" if dy > 0 else "above"
    return "right of" if dx > 0 else "left of"
