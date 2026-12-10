import unittest
from datetime import date

from usage import query
from usage.query import QueryError


class PeriodBoundsTest(unittest.TestCase):
    def test_week_runs_monday_to_sunday(self):
        self.assertEqual(query.period_bounds("week", "2015-01-07"), (date(2015, 1, 5), date(2015, 1, 11)))

    def test_month_ends_on_its_last_day(self):
        self.assertEqual(query.period_bounds("month", "2015-02-14"), (date(2015, 2, 1), date(2015, 2, 28)))
        self.assertEqual(query.period_bounds("month", "2014-12-31"), (date(2014, 12, 1), date(2014, 12, 31)))

    def test_unknown_period(self):
        with self.assertRaises(QueryError):
            query.period_bounds("fortnight", "2015-01-07")


class AnswersTest(unittest.TestCase):
    """Against the committed data files, using values checked on the pages."""

    def test_list_homes_covers_all_twenty(self):
        homes = query.list_homes()["homes"]
        self.assertEqual(len(homes), 20)
        detailed = {h["home"] for h in homes if h["detail"] == "every recorded day"}
        self.assertEqual(detailed, {2, 9, 19})

    def test_day_matches_the_replay(self):
        d = query.get_day(2, "2015-01-07")
        self.assertEqual(d["kwh"], 15.547)
        self.assertEqual(d["weekday"], "Wednesday")
        kettle = next(a for a in d["appliances"] if a["name"] == "Kettle")
        self.assertEqual(kettle["runs"], 11)
        self.assertEqual(sum(1 for r in d["runs_in_detail"] if r["appliance"] == "Kettle"), 11)

    def test_week_counts_only_complete_days_in_the_average(self):
        w = query.get_period(2, "week", "2015-01-07")
        self.assertEqual((w["first"], w["last"]), ("2015-01-05", "2015-01-11"))
        self.assertEqual(w["complete_days"], 5)
        complete = [d["kwh"] for d in w["days"] if d["complete"]]
        self.assertAlmostEqual(w["average_complete_day_kwh"], sum(complete) / 5, places=2)
        self.assertEqual(w["previous"]["first"], "2014-12-29")

    def test_ranking_is_ordered(self):
        r = query.rank_periods(9, "week", appliance="heater", top=5)
        values = [x["average_complete_day_kwh"] for x in r["ranked"]]
        self.assertEqual(values, sorted(values, reverse=True))
        self.assertEqual(r["measure"], "Electric heater")

    def test_appliance_runs_add_up(self):
        u = query.appliance_usage(2, "kettle", "2015-01-07", "2015-01-07")
        self.assertEqual(u["runs"], 11)

    def test_appliance_names_match_from_the_start_of_a_word(self):
        self.assertEqual(query.appliance_usage(2, "fridge", "2015-01-07", "2015-01-07")["appliance"], "Fridge-freezer")
        self.assertEqual(query.appliance_usage(2, "dish", "2015-01-07", "2015-01-07")["appliance"], "Dishwasher")
        self.assertEqual(query.appliance_usage(9, "washer", "2015-01-07", "2015-01-07")["appliance"], "Washer-dryer")

    def test_helpful_errors(self):
        for call in (lambda: query.get_day(5, "2015-01-07"), lambda: query.get_day(2, "7 Jan"),
                     lambda: query.get_day(2, "2010-01-01"), lambda: query.appliance_usage(2, "washer", "2015-01-01", "2015-01-02")):
            with self.assertRaises(QueryError):
                call()

    def test_appliance_costs_match_the_appliances_page(self):
        c = query.appliance_costs(2)
        self.assertEqual(c["price_p"], 33)
        self.assertEqual(c["appliances"][0]["name"], "Dishwasher")
        self.assertAlmostEqual(c["appliances"][0]["cost_year_gbp"], 166.7, places=1)  # the page shows £167
        fridge = next(a for a in c["appliances"] if a["name"] == "Fridge-freezer")
        self.assertIsNone(fridge["uses_week"])
        self.assertIsNone(fridge["idle_w"])

    def test_appliance_costs_follow_the_price(self):
        at33, at25 = query.appliance_costs(2), query.appliance_costs(2, 25)
        self.assertAlmostEqual(at25["monitored_cost_year_gbp"], at33["monitored_cost_year_gbp"] * 25 / 33, delta=0.05)
        for bad in (0, 500, True, "33"):
            with self.assertRaises(QueryError):
                query.appliance_costs(2, bad)

    def test_appliance_timing_counts_every_use_once(self):
        t = query.appliance_timing(2, "dish")
        self.assertEqual(t["appliance"], "Dishwasher")
        self.assertAlmostEqual(sum(t["uses_starting"].values()), 1, delta=0.02)
        self.assertEqual(len(t["average_day_wh_by_hour"]), 24)
        self.assertIsNone(query.appliance_timing(2, "fridge")["uses_starting"])

    def test_compare_appliance_ranks_this_home(self):
        c = query.compare_appliance(2, "dishwasher")
        self.assertEqual((c["homes_with_one"], c["rank_from_highest"]), (15, 3))
        self.assertEqual(c["homes"][2]["home"], 2)
        self.assertIn("nothing to compare", query.compare_appliance(19, "bread")["note"])
        with self.assertRaises(QueryError):
            query.compare_appliance(5, "kettle")

    def test_all_homes(self):
        self.assertEqual(len(query.all_homes_by_hour("winter")["hours"]), 24)
        self.assertEqual(len(query.compare_homes()["homes"]), 20)
