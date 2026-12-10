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
        cov, kwh, apps, runs, _ = day_summary(rows(lambda t: [500, 100, 0] + [0] * 7), NAMES)
        self.assertAlmostEqual(cov, 1, places=2)
        self.assertAlmostEqual(kwh, 12, places=1)
        self.assertAlmostEqual(apps[0], 2.4, places=1)
        self.assertEqual(apps[1], 0)

    def test_runs_are_counted_but_not_for_background(self):
        _, _, apps, runs, run_kwh = day_summary(rows(kettle_twice), NAMES)
        self.assertEqual(runs, [None, 2])
        self.assertAlmostEqual(apps[1], 2 * 2000 * 180 / 3600 / 1000, places=2)  # 0.2 kWh

    def test_energy_per_use_leaves_out_standby(self):
        # A kettle base that draws 20 W all day: its day total includes 0.48 kWh of standby,
        # but the energy of its two uses is only the two 3-minute boils.
        def with_standby(t):
            p = kettle_twice(t)
            p[2] += 20
            return p
        _, _, apps, runs, run_kwh = day_summary(rows(with_standby), NAMES)
        self.assertEqual(runs[1], 2)
        self.assertAlmostEqual(apps[1], 0.2 + 20 * 24 / 1000, places=2)
        self.assertAlmostEqual(run_kwh[1], 2 * 2020 * 180 / 3600 / 1000, places=2)
        self.assertIsNone(run_kwh[0])  # the fridge runs by itself: no uses

    def test_gaps_lower_the_coverage(self):
        half = [r for r in rows(lambda t: [500] + [0] * 9) if r[0] < 43200]
        cov, kwh, _, _, _ = day_summary(half, NAMES)
        self.assertAlmostEqual(cov, 0.5, places=2)
        self.assertAlmostEqual(kwh, 6, places=1)
