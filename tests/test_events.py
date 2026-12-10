import unittest

from usage.days import events


def readings(spans, plug_w):
    """8-second readings for a day: plug at plug_w during each (start, end) span in seconds, else 0."""
    rows = []
    for t in range(0, 6 * 3600, 8):
        on = any(a <= t < b for a, b in spans)
        rows.append((t, 1_000_000 + t, [0] + [plug_w if on else 0] + [0] * 8))
    return rows


class EventsTest(unittest.TestCase):
    def test_programme_tail_blip_is_not_a_second_run(self):
        # A two-hour cycle at 750 W, then a minute at 100 W half an hour later (the end-of-programme fan, about 1.7 Wh).
        rows = readings([(3600, 3600 + 7200)], 750)
        rows = [(t, u, [0, 100 if 12600 <= t < 12660 else w[1]] + [0] * 8) for t, u, w in rows]
        runs = events(rows, 1, "Dishwasher")
        self.assertEqual(len(runs), 1)
        self.assertAlmostEqual(runs[0]["wh"], 1500, delta=5)

    def test_short_kettle_boils_still_count(self):
        rows = readings([(600, 690), (3000, 3090)], 2000)  # two 90-second boils, 50 Wh each
        self.assertEqual(len(events(rows, 1, "Kettle")), 2)

    def test_small_runs_count_on_appliances_without_programmes(self):
        rows = readings([(600, 640)], 900)  # 40 s of microwave, 10 Wh
        self.assertEqual(len(events(rows, 1, "Microwave")), 1)


if __name__ == "__main__":
    unittest.main()
