import unittest

from usage.readings import drop_frozen, frozen_free


def row(t, w):
    return t, 1_000_000 + t, [w, 0] + [0] * 8


class DropFrozenTest(unittest.TestCase):
    def test_long_identical_stretch_becomes_a_gap(self):
        rows = [row(0, 300)] + [row(8 + 8 * k, 2729) for k in range(100)] + [row(808, 310)]
        out = drop_frozen(rows)
        self.assertEqual([r[0] for r in out], [0, 8, 808])

    def test_short_repeats_are_kept(self):
        rows = [row(8 * k, 2729) for k in range(10)] + [row(80, 300)]
        self.assertEqual(drop_frozen(rows), rows)

    def test_stream_gives_the_same_rows(self):
        rows = ([row(8 * k, 300 + k % 3) for k in range(50)] + [row(400 + 8 * k, 2729) for k in range(100)]
                + [row(1200 + 8 * k, 120) for k in range(5)])
        self.assertEqual(list(frozen_free(iter(rows))), [r for r in rows if not (408 <= r[0] < 1200)])

    def test_changing_readings_are_untouched(self):
        rows = [row(8 * k, 300 + k % 3) for k in range(200)]
        self.assertEqual(drop_frozen(rows), rows)
