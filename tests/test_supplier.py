import unittest

from usage.supplier import home_profile, summarise

NAMES = ["Fridge", "Washing machine"] + [None] * 7


def hour(key, whole, fridge=0, washer=0, seconds=3600):
    return key, seconds, whole, [fridge, washer] + [0] * 7


class HomeProfileTest(unittest.TestCase):
    def test_groups_and_unmonitored_rest(self):
        n, p = home_profile([hour("2014-01-01 17", 1000, fridge=100, washer=600)], NAMES)
        self.assertEqual(n, 1)
        self.assertEqual(p[17]["cold"], 100)
        self.assertEqual(p[17]["washing"], 600)
        self.assertEqual(p[17]["unmonitored"], 300)
        self.assertEqual(p[17]["total"], 1000)
        self.assertEqual(p[3]["total"], 0)

    def test_incomplete_hours_are_left_out(self):
        n, _ = home_profile([hour("2014-01-01 17", 1000, seconds=1800)], NAMES)
        self.assertEqual(n, 0)

    def test_season_filter_by_month(self):
        rows = [hour("2014-01-01 17", 1000), hour("2014-07-01 17", 400)]
        self.assertEqual(home_profile(rows, NAMES, {6, 7, 8})[1][17]["total"], 400)

    def test_average_of_two_days_is_mean_power(self):
        rows = [hour("2014-01-01 08", 200), hour("2014-01-02 08", 400)]
        self.assertEqual(home_profile(rows, NAMES)[1][8]["total"], 300)

    def test_plugs_above_the_meter_do_not_make_negative_rest(self):
        self.assertEqual(home_profile([hour("2014-01-01 17", 500, washer=600)], NAMES)[1][17]["unmonitored"], 0)


class SummariseTest(unittest.TestCase):
    def test_each_home_counts_the_same(self):
        week = lambda w, washer=0: [hour(f"2014-01-{d:02d} {h:02d}", w, washer=washer if h == 17 else 0)
                                     for d in range(1, 8) for h in range(24)]
        a = home_profile(week(100), NAMES)
        b = home_profile(week(300, washer=200), NAMES)
        s = summarise({1: a, 2: b})
        self.assertEqual(s["homes_count"], 2)
        self.assertEqual(s["hours"][5]["total"], 200)
        self.assertEqual(s["daily_kwh"], 4.8)
        self.assertEqual(s["shift"]["washing_peak_kwh"], 0.1)  # 100 W average for one hour
        self.assertEqual(s["shift"]["share_of_washing_in_peak"], 1)
        self.assertEqual([h["kwh_day"] for h in s["homes"]], [2.4, 7.2])
