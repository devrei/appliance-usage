import unittest

from usage.days import events, uses_by_day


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


def whole_day(day_no, spans, plug_w):
    """8-second readings for one whole day; spans are (start, end) in seconds from that day's midnight."""
    base = 1_000_000 + day_no * 86400
    return [(t, base + t, [0] + [plug_w if any(a <= t < b for a, b in spans) else 0] + [0] * 8) for t in range(0, 86400, 8)]


class MidnightTest(unittest.TestCase):
    def test_a_use_across_midnight_counts_once_on_the_day_it_started(self):
        # A dishwasher on from 23:00 to 01:00 at 750 W (1500 Wh), then again at 10:00 the next day.
        days = [("2014-01-01", whole_day(0, [(23 * 3600, 86400)], 750)),
                ("2014-01-02", whole_day(1, [(0, 3600), (10 * 3600, 12 * 3600)], 750))]
        out = {day: uses[1] for day, _, uses in uses_by_day(days, [(1, "Dishwasher")])}
        self.assertEqual(len(out["2014-01-01"]), 1)
        self.assertAlmostEqual(out["2014-01-01"][0]["wh"], 1500, delta=5)
        self.assertEqual([r["start"] for r in out["2014-01-02"]], [10 * 3600])

    def test_a_missing_day_breaks_the_chain(self):
        days = [("2014-01-01", whole_day(0, [(23 * 3600, 86400)], 750)),
                ("2014-01-03", whole_day(2, [(0, 3600)], 750))]
        out = {day: uses[1] for day, _, uses in uses_by_day(days, [(1, "Dishwasher")])}
        self.assertAlmostEqual(out["2014-01-01"][0]["wh"], 750, delta=5)
        self.assertEqual(len(out["2014-01-03"]), 1)
