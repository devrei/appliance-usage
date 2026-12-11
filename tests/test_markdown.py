import unittest

from usage.markdown import inline, slug, to_html


class InlineTest(unittest.TestCase):
    def test_bold_italic_code_and_links(self):
        self.assertEqual(inline("**90%** of a *day*, see `FULL`"), "<strong>90%</strong> of a <em>day</em>, see <code>FULL</code>")
        self.assertEqual(inline("[REFIT](https://doi.org/x?a=1&b=2)"), '<a href="https://doi.org/x?a=1&amp;b=2">REFIT</a>')

    def test_text_is_escaped_and_code_is_left_alone(self):
        self.assertEqual(inline("<b> & `*not italic*`"), "&lt;b&gt; &amp; <code>*not italic*</code>")

    def test_a_lone_star_is_not_italic(self):
        self.assertEqual(inline("2 * 3 = 6"), "2 * 3 = 6")


class BlocksTest(unittest.TestCase):
    def test_headings_get_ids_except_the_title(self):
        self.assertEqual(to_html("# Title\n\n## Uses a week?"), '<h1>Title</h1>\n<h2 id="uses-a-week">Uses a week?</h2>\n')

    def test_paragraph_lines_join(self):
        self.assertEqual(to_html("one\ntwo\n\nthree"), "<p>one two</p>\n<p>three</p>\n")

    def test_lists_with_run_on_lines(self):
        self.assertEqual(to_html("- a\n  more\n- b"), "<ul>\n<li>a more</li>\n<li>b</li>\n</ul>\n")
        self.assertEqual(to_html("1. first\n2. second"), "<ol>\n<li>first</li>\n<li>second</li>\n</ol>\n")

    def test_note(self):
        self.assertEqual(to_html("> Real data,\n> not simulated."), '<aside class="note"><p>Real data, not simulated.</p></aside>\n')

    def test_table(self):
        out = to_html("| Rule | Value |\n|---|---:|\n| Complete day | **90%** |")
        self.assertIn("<thead><tr><th>Rule</th><th>Value</th></tr></thead>", out)
        self.assertIn("<tr><td>Complete day</td><td><strong>90%</strong></td></tr>", out)

    def test_slug(self):
        self.assertEqual(slug("When a use crosses midnight"), "when-a-use-crosses-midnight")


if __name__ == "__main__":
    unittest.main()
