"""Turn the small part of Markdown the visitor pages use into HTML.

Python's standard library has no Markdown converter and the site uses no libraries, so this
handles only what those pages need:

- # to ### headings (## and ### get an id, so a section can be linked to)
- paragraphs, one or more lines
- lists with "- " or "1. " at one level; an item can run on over indented lines
- notes with "> "
- tables: a | header | row, a | --- | row, then | body | rows
- inside text: **bold**, *italic*, `code` and [links](address)

Anything else is plain text. All text is escaped, so a page cannot carry raw HTML.
"""

from __future__ import annotations

import html
import re

# Inside text.
_CODE = re.compile(r"`([^`]+)`")                      # `code`
_LINK = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")      # [words](address); the address has no spaces
_BOLD = re.compile(r"\*\*(.+?)\*\*")                  # **bold**, the shortest run
# *italic*: a single star that is not part of ** and not inside a word, with no space just inside
# either star, so "2 * 3 * 4" stays as it is.
_ITALIC = re.compile(r"(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])")

# The first line of a block.
_HEADING = re.compile(r"(#{1,3}) (.+)")               # "## Text": the number of # is the level
_BULLET = re.compile(r"- (.*)")                       # "- item"
_NUMBER = re.compile(r"\d+\. (.*)")                   # "1. item"; the numbers themselves are not kept


def slug(text: str) -> str:
    """A heading's text as an id: "Uses a week?" -> "uses-a-week"."""
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def inline(text: str) -> str:
    """One run of text as HTML, with its code, links, bold and italic."""
    parts = _CODE.split(text)  # odd parts are code, kept exactly as written
    out = []
    for i, part in enumerate(parts):
        if i % 2:
            out.append(f"<code>{html.escape(part)}</code>")
            continue
        s = html.escape(part, quote=False)
        s = _LINK.sub(lambda m: f'<a href="{m[2].replace(chr(34), "&quot;")}">{m[1]}</a>', s)  # already escaped above
        s = _BOLD.sub(r"<strong>\1</strong>", s)
        s = _ITALIC.sub(r"<em>\1</em>", s)
        out.append(s)
    return "".join(out)


def _cells(line: str) -> list[str]:
    """The cells of one table row: "| a | b |" -> ["a", "b"]."""
    return [c.strip() for c in line.strip().strip("|").split("|")]


def _table(lines: list[str]) -> str:
    """A table: the first line is the header, the second the | --- | line (skipped), the rest are rows.

    It goes in the same scrolling .table-wrap the charts' table views use, so a wide table scrolls on a phone.
    """
    head, body = _cells(lines[0]), [_cells(l) for l in lines[2:]]
    th = "".join(f"<th>{inline(c)}</th>" for c in head)
    rows = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>\n" for r in body)
    return f'<div class="table-wrap"><table>\n<thead><tr>{th}</tr></thead>\n<tbody>\n{rows}</tbody>\n</table></div>'


def _list(lines: list[str], tag: str, item: re.Pattern) -> str:
    """A <ul> or <ol>: each line that starts an item begins a new one; any other line joins the item above."""
    items: list[str] = []
    for line in lines:
        m = item.fullmatch(line)
        if m:
            items.append(m[1])
        else:  # an indented line carries on the item above
            items[-1] += " " + line.strip()
    return f"<{tag}>\n" + "".join(f"<li>{inline(i)}</li>\n" for i in items) + f"</{tag}>"


def _block(lines: list[str]) -> str:
    """One block (the lines between blank lines) as HTML, its kind told by its first line."""
    first = lines[0]
    if m := _HEADING.fullmatch(first):
        level, text = len(m[1]), m[2].strip()
        ident = f' id="{slug(text)}"' if level > 1 else ""
        heading = f"<h{level}{ident}>{inline(text)}</h{level}>"
        # Text written straight under a heading, with no blank line, is its own block.
        return heading if len(lines) == 1 else heading + "\n" + _block(lines[1:])
    # A table needs its | --- | line second: a line of only |, -, : and spaces.
    if first.startswith("|") and len(lines) >= 2 and set(lines[1].replace("|", "").strip()) <= set("-: "):
        return _table(lines)
    if _BULLET.fullmatch(first):
        return _list(lines, "ul", _BULLET)
    if _NUMBER.fullmatch(first):
        return _list(lines, "ol", _NUMBER)
    if first.startswith(">"):
        text = " ".join(l.lstrip(">").strip() for l in lines)
        return f'<aside class="note"><p>{inline(text)}</p></aside>'
    return f"<p>{inline(' '.join(l.strip() for l in lines))}</p>"


def to_html(text: str) -> str:
    """A whole Markdown document as HTML. Blocks are separated by blank lines."""
    blocks, cur = [], []
    for line in text.splitlines():
        if line.strip():
            cur.append(line.rstrip())
        elif cur:
            blocks.append(cur)
            cur = []
    if cur:
        blocks.append(cur)
    return "\n".join(_block(b) for b in blocks) + "\n"
