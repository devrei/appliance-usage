import unittest

from usage.readings import frozen_free
from usage.hourly import hourly


def reading(local, unix, aggregate, kettle=0, issue=0):
    return local, unix, [aggregate, kettle] + [0] * 8, issue


class HourlyTest(unittest.TestCase):
    def test_steady_power_for_an_hour_is_its_watts_in_wh(self):
        rows = [reading(f"2014-01-01 10:{m:02d}:00", 1_000_000 + m * 60, 1000) for m in range(60)]
        rows.append(reading("2014-01-01 11:00:00", 1_000_000 + 3600, 1000))
        h = hourly(rows)
        self.assertEqual(list(h), ["2014-01-01 10"])
        seconds, issues, aggregate_wh = h["2014-01-01 10"][:3]
        self.assertEqual(seconds, 3600)
        self.assertAlmostEqual(aggregate_wh, 1000)

    def test_kettle_for_three_minutes(self):
        rows = [reading("2014-01-01 07:00:00", 0, 2100, kettle=2000),
                reading("2014-01-01 07:03:00", 180, 100, kettle=0)]
        cell = hourly(iter([rows[0], reading("2014-01-01 07:01:30", 90, 2100, kettle=2000), rows[1]]))["2014-01-01 07"]
        self.assertAlmostEqual(cell[3], 2000 * 180 / 3600)  # 100 Wh

    def test_long_gaps_count_as_missing(self):
        rows = [reading("2014-01-01 00:00:00", 0, 500), reading("2014-01-01 05:00:00", 18000, 500)]
        self.assertEqual(hourly(rows), {})

    def test_issue_flags_are_counted(self):
        rows = [reading("2014-01-01 00:00:00", 0, 500, issue=1), reading("2014-01-01 00:00:08", 8, 500)]
        self.assertEqual(hourly(rows)["2014-01-01 00"][1], 1)

    def test_frozen_stretch_counts_as_missing(self):
        # 30 minutes stuck at exactly 2163 W on every channel: no energy, no recorded seconds.
        stuck = [reading(f"2014-01-01 10:{m:02d}:00", 1_000_000 + m * 60, 2163, kettle=2163) for m in range(31)]
        cell = hourly(frozen_free(stuck + [reading("2014-01-01 10:31:00", 1_000_000 + 31 * 60, 300)]))
        self.assertEqual(cell, {})


if __name__ == "__main__":
    unittest.main()
