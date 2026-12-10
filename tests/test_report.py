import unittest

from usage.report import day_summary

NAMES = [(1, "Fridge"), (2, "Kettle")]


def rows(power_at):
    """One reading every 8 s for a whole day; power_at(t) gives [10 powers]."""
    return [(t, 1_000_000 + t, power_at(t)) for t in range(0, 86400, 8)]


def kettle_twice(t):
    on = 7 * 3600 <= t < 7 * 3600 + 180 or 18 * 3600 <= t < 18 * 3600 + 180
    kettle = 2000 if on else 0
    return [100 + kettle, 100, kettle] + [0] * 7


class DaySummaryTest(unittest.TestCase):
    def test_full_day_of_steady_power(self):
        cov, kwh, apps, runs = day_summary(rows(lambda t: [500, 100, 0] + [0] * 7), NAMES)
        self.assertAlmostEqual(cov, 1, places=2)
        self.assertAlmostEqual(kwh, 12, places=1)
        self.assertAlmostEqual(apps[0], 2.4, places=1)
        self.assertEqual(apps[1], 0)

    def test_runs_are_counted_but_not_for_background(self):
        _, _, apps, runs = day_summary(rows(kettle_twice), NAMES)
        self.assertEqual(runs, [None, 2])
        self.assertAlmostEqual(apps[1], 2 * 2000 * 180 / 3600 / 1000, places=2)  # 0.2 kWh

    def test_gaps_lower_the_coverage(self):
        half = [r for r in rows(lambda t: [500] + [0] * 9) if r[0] < 43200]
        cov, kwh, _, _ = day_summary(half, NAMES)
        self.assertAlmostEqual(cov, 0.5, places=2)
        self.assertAlmostEqual(kwh, 6, places=1)
