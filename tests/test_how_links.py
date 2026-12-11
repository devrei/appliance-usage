import re
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"


class HowLinksTest(unittest.TestCase):
    def test_every_link_to_the_numbers_page_finds_its_section(self):
        page = (WEB / "how-the-numbers-work.html").read_text()
        ids = set(re.findall(r'id="([a-z0-9-]+)"', page))
        wanted = {}
        for f in [*WEB.glob("*.html"), *WEB.glob("js/**/*.js")]:
            text = f.read_text()
            for section in re.findall(r"how-the-numbers-work\.html#([a-z0-9-]+)", text) + re.findall(r"howLink\('([a-z0-9-]+)'\)", text):
                wanted.setdefault(section, f.name)
        missing = {s: f for s, f in wanted.items() if s not in ids}
        self.assertEqual(missing, {}, "these links point at sections the page does not have")


if __name__ == "__main__":
    unittest.main()
