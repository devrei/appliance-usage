"""Make the site's reading pages from Markdown.

    python3 -m usage.visitor_pages           # write web/<name>.html for each docs/visitors/<name>.md
    python3 -m usage.visitor_pages --check   # only report pages that no longer match their Markdown

Each page's title is its "# " heading and its link-preview description is its first paragraph.
The HTML is committed next to the rest of the site, so the site still needs no build step:
edit the Markdown, run this, commit both.
"""

from __future__ import annotations

import argparse
import html
import re
import sys
from pathlib import Path

from .markdown import to_html

SITE = "https://devrei.github.io/appliance-usage/"

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <!-- Made by python3 -m usage.visitor_pages from docs/visitors/{name}.md: edit that file, not this one. -->
  <!-- A portfolio demo, not a public service: keep it out of search results. -->
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <title>{title} · Appliance Usage</title>
  <meta name="description" content="{description}">
  <!-- Link previews (LinkedIn, Slack, messages). The image is made from og-card.html. -->
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Appliance Usage">
  <meta property="og:title" content="{title} · Appliance Usage">
  <meta property="og:description" content="{description}">
  <meta property="og:url" content="{site}{name}.html">
  <meta property="og:image" content="{site}og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Which costs more to run for a year? A fridge-freezer at £103 against a dishwasher at £167, each drawn as a 24-hour clock of its average day.">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="css/main.css">
  <link rel="stylesheet" href="css/pages/doc.css">
</head>
<body>
  <site-header></site-header>

  <main class="doc">
    <article class="prose">
{body}    </article>
  </main>

  <site-footer></site-footer>
  <script type="module" src="js/pages/doc.js"></script>
</body>
</html>
"""


def plain(markdown: str) -> str:
    """Markdown text without its marks: links keep their words, ** * and ` go."""
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", markdown)
    return re.sub(r"[*`]", "", text)


def render(name: str, text: str) -> str:
    """The whole HTML page for one Markdown file."""
    blocks = [b.strip() for b in text.strip().split("\n\n")]
    if not blocks[0].startswith("# "):
        raise ValueError(f"{name}.md must start with a '# ' title")
    title = plain(blocks[0][2:].strip())
    # The description is the first ordinary paragraph after the title: not a heading, list, table or note.
    first = next((b for b in blocks[1:] if not b.startswith(("#", "-", "|", ">")) and not re.match(r"\d+\. ", b)), "")
    description = " ".join(plain(first).split())
    # Indented to sit inside <article> in the template, so the committed HTML reads tidily in a diff.
    body = "".join(f"      {line}\n" if line else "\n" for line in to_html(text).splitlines())
    return PAGE.format(name=name, title=html.escape(title), description=html.escape(description), site=SITE, body=body)


def build(src: Path, out: Path, check: bool = False) -> list[str]:
    """Write (or, with check, only compare) every page; returns the names that were out of date.

    A page is only rewritten when it differs, so running this changes nothing when nothing changed.
    The test in tests/test_visitor_pages.py runs it with check=True to catch a page left stale.
    """
    stale = []
    for md in sorted(src.glob("*.md")):
        page = out / f"{md.stem}.html"
        want = render(md.stem, md.read_text())
        if not page.exists() or page.read_text() != want:
            stale.append(md.stem)
            if not check:
                page.write_text(want)
    return stale


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--src", default="docs/visitors")
    p.add_argument("--out", default="web")
    p.add_argument("--check", action="store_true", help="report pages that differ from their Markdown; write nothing")
    a = p.parse_args(argv)
    stale = build(Path(a.src), Path(a.out), a.check)
    if a.check and stale:
        sys.exit(f"out of date: {', '.join(stale)} (run python3 -m usage.visitor_pages)")
    print("written:" if not a.check else "up to date", ", ".join(stale) if not a.check else "")


if __name__ == "__main__":
    main()
