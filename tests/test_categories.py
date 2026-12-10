import unittest

from usage.homes import APPLIANCES, category


class CategoryTest(unittest.TestCase):
    def test_every_named_appliance_has_a_group(self):
        missing = {n for names in APPLIANCES.values() for n in names if n and not category(n)}
        self.assertEqual(missing, set())

    def test_examples(self):
        self.assertEqual(category("Washer-dryer"), "washing")
        self.assertEqual(category("Garage washer-dryer"), "washing")
        self.assertEqual(category("Tumble dryer"), "washing")
        self.assertEqual(category("Dishwasher"), "washing")
        self.assertEqual(category("Fridge-freezer 2"), "cold")
        self.assertEqual(category("Bedroom TV site"), "screens")
        self.assertEqual(category("Bread maker"), "cooking")
        self.assertEqual(category("Overhead fan"), "heating")
        self.assertEqual(category("Pond pump"), "other")
