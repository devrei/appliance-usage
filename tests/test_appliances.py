import unittest

from usage.appliances import from_report, kind, one_row_per_kind, quartiles


class KindTest(unittest.TestCase):
    def test_names_from_different_homes_meet_as_one_kind(self):
        self.assertEqual(kind("Garage fridge"), "Fridge")
        self.assertEqual(kind("Fridge-freezer 2"), "Fridge-freezer")
        self.assertEqual(kind("Chest freezer"), "Freezer")
        self.assertEqual(kind("TV and satellite"), "TV")
        self.assertEqual(kind("Bedroom TV site"), "TV")
        self.assertEqual(kind("Desktop computer"), "Computer")

    def test_washer_dryer_is_not_a_washing_machine(self):
        self.assertEqual(kind("Garage washer-dryer"), "Washer-dryer")
        self.assertEqual(kind("Washing machine 2"), "Washing machine")

    def test_unknown_names_have_no_kind(self):
        self.assertIsNone(kind("Pond pump"))


class OneRowPerKindTest(unittest.TestCase):
    def test_two_plugs_of_one_kind_are_one_home(self):
        names = [(1, "Freezer 1"), (2, "Freezer 2"), (3, "Kettle")]
        rows = one_row_per_kind(7, names, {1: 1.081, 2: 0.032, 3: 0.2}, 300)
        self.assertEqual(set(rows), {"Freezer", "Kettle"})
        self.assertEqual(rows["Freezer"], {"home": 7, "name": "Freezer 1 + Freezer 2", "plugs": 2, "kwh_day": 1.113, "days": 300})
        self.assertEqual(rows["Kettle"]["plugs"], 1)
        self.assertEqual(rows["Kettle"]["name"], "Kettle")


class QuartilesTest(unittest.TestCase):
    def test_quartiles(self):
        self.assertEqual(quartiles([5, 1, 3, 2, 4, 6, 8, 7]), (3, 5, 7))

    def test_empty(self):
        self.assertIsNone(quartiles([]))


class FromReportTest(unittest.TestCase):
    # Two appliances (a kettle and a fridge); days are [date, recorded share, kWh, [kWh each], [runs each]].
    report = {
        "appliances": [{"name": "Kettle", "background": False}, {"name": "Fridge", "background": True}],
        "days": [
            ["2015-01-05", 1.0, 10, [0.6, 0.8], [8, None]],   # Monday
            ["2015-01-06", 1.0, 10, [0.4, 0.8], [6, None]],
            ["2015-01-07", 0.5, 5, [0.1, 0.4], [1, None]],    # half recorded: left out
            ["2015-01-08", 1.0, 10, [0.5, 0.8], [7, None]],
            ["2015-01-09", 1.0, 10, [0.5, 0.8], [7, None]],
            ["2015-01-12", 1.0, 10, [0.9, 0.8], [9, None]],   # next week: only one complete day
        ],
    }

    def test_averages_use_complete_days_only(self):
        full, apps, _ = from_report(self.report)
        self.assertEqual(full, 5)
        self.assertAlmostEqual(apps[0]["kwh_day"], 0.58)
        self.assertAlmostEqual(apps[0]["runs_week"], 37 / 5 * 7, places=1)

    def test_background_appliances_have_no_runs(self):
        self.assertIsNone(from_report(self.report)[1][1]["runs_week"])

    def test_weeks_need_four_complete_days(self):
        weekly = from_report(self.report)[1][0]["weekly"]
        self.assertEqual(weekly, [["2015-01-05", 0.5], ["2015-01-12", None]])


if __name__ == "__main__":
    unittest.main()
