import unittest
from pathlib import Path

from usage.visitor_pages import build, plain, render

ROOT = Path(__file__).resolve().parents[1]


class RenderTest(unittest.TestCase):
    def test_title_and_description_come_from_the_markdown(self):
        page = render("demo", "# How it **works**\n\nReal [REFIT](https://x) data & `code`.\n\n## More\n\nText.")
        self.assertIn("<title>How it works · Appliance Usage</title>", page)
        self.assertIn('<meta name="description" content="Real REFIT data &amp; code.">', page)
        self.assertIn('content="https://devrei.github.io/appliance-usage/demo.html"', page)
        self.assertIn('<h2 id="more">More</h2>', page)

    def test_a_page_needs_a_title(self):
        with self.assertRaises(ValueError):
            render("demo", "No title here.")

    def test_plain_drops_marks(self):
        self.assertEqual(plain("**90%** of a [day](x) in `code`"), "90% of a day in code")


class CommittedPagesTest(unittest.TestCase):
    def test_every_page_matches_its_markdown(self):
        stale = build(ROOT / "docs" / "visitors", ROOT / "web", check=True)
        self.assertEqual(stale, [], "run python3 -m usage.visitor_pages and commit the pages")


if __name__ == "__main__":
    unittest.main()
