import csv
import gzip
import tempfile
import unittest
from pathlib import Path

from usage.hourly_files import daily_totals, read_hourly

HEADER = ["hour", "seconds", "issues", "aggregate_wh"] + [f"appliance{i}_wh" for i in range(1, 10)]


def write_hourly(path, rows):
    """rows: (hour, seconds, whole-home Wh, kettle Wh on plug 2)."""
    with gzip.open(path, "wt", newline="") as f:
        w = csv.writer(f)
        w.writerow(HEADER)
        for hour, secs, whole, kettle in rows:
            w.writerow([hour, secs, 0, whole, 0, kettle] + [0] * 7)


class HourlyFilesTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.path = Path(self.dir.name) / "house_1.csv.gz"
        write_hourly(self.path, [
            ("2014-01-01 07", 3600, 500, 100),
            ("2014-01-01 08", 1800, 300, 50),
            ("2014-01-02 07", 3600, 400, 0),
        ])

    def tearDown(self):
        self.dir.cleanup()

    def test_rows_come_back_as_numbers(self):
        first = next(read_hourly(self.path))
        self.assertEqual(first[:3], ("2014-01-01 07", 3600.0, 500.0))
        self.assertEqual(first[3][1], 100.0)  # plug 2 is the second plug

    def test_days_add_up_their_hours_by_channel(self):
        totals = daily_totals(self.path)
        seconds, wh = totals["2014-01-01"]
        self.assertEqual(seconds, 5400)
        self.assertEqual(wh[0], 800)  # whole home
        self.assertEqual(wh[2], 150)  # the kettle's plug
        self.assertEqual(totals["2014-01-02"][1][2], 0)


if __name__ == "__main__":
    unittest.main()
