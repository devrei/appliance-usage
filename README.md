# Appliance Usage

[![Tests](https://github.com/devrei/appliance-usage/actions/workflows/tests.yml/badge.svg)](https://github.com/devrei/appliance-usage/actions/workflows/tests.yml) [![CodeQL](https://github.com/devrei/appliance-usage/actions/workflows/codeql.yml/badge.svg)](https://github.com/devrei/appliance-usage/actions/workflows/codeql.yml) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

What each appliance in a real home costs, when it runs and how it compares with other homes, from power readings taken every 8 seconds.

**Site:** <https://devrei.github.io/appliance-usage/>

![The Appliances page: Home 2's monitored appliances ranked by yearly cost, with a strip of when each runs](docs/screenshots/appliances.png)

The homepage (`index.html`) opens with a quick guess: which of two real appliances in the same home cost more to run for a year. Tap one and both show their average day as a 24-hour clock with the answer.

![The homepage: Fridge-freezer or dishwasher, which cost more to run for a year? The answer shows each one's 24-hour clock: £103 and £167](docs/screenshots/landing.png)

From there, two views of the same real data:

- **Homeowner**, for one of three homes. Costs use an electricity price you can change (33p per kWh until you do, about Ofgem's 2027 cap rate).
  - **Overview** (`overview.html`, the first page of the app): the home's average day and yearly cost, its rank among the 20 homes, findings worth a look (its biggest cost, an appliance that could run later, standby waste, an appliance far above other homes'), where its energy goes and its average day month by month.
  - **Appliances** (`appliances.html`): every monitored appliance, ranked by what it costs in a year. Each opens its own page: one line on how it was used ("used about once a day, mostly in the evening, at 47p a go"), its average day as a 24-hour clock with its yearly cost in the middle, uses a week and energy per use, idle draw, a weekday-by-hour heatmap of when it runs, its average day week by week, and how it compares with the same kind of appliance in the other REFIT homes.
  - **Day replay** (`replay.html`): one of seven real days. The day opens whole: a 24-hour dial (or a lane per appliance), the whole home's power, and a history of everything switched on, with pictures of the appliances. Play replays it like a video, from 1 minute to 1 hour per second, with a live clock.
  - **Weeks and months** (`report.html`): each home's 15 to 20 recorded months, a week or a month at a time: energy per day, the average day compared with the period before, and what each appliance used and how many times it ran.
- **Energy supplier** (`supplier.html`): all 20 homes together. When the average home uses electricity hour by hour (all year, winter or summer), which appliance groups make up the evening peak (16:00–19:00), how much of that peak is washing and drying that could run at another time, and how each home compares.

[How the numbers are worked out](web/how-the-numbers-work.html) (`how-the-numbers-work.html`) explains, for visitors, the rules behind every figure: complete days, uses, costs and comparisons.

`design.html` shows the design system the pages are built from: colours, type, spacing and every chart and control, each with the pages that use it.

| One appliance | Day replay |
|---|---|
| ![Home 2's dishwasher: its picture, one line on how it was used, where it sits among 15 homes' dishwashers, and a 24-hour clock of its average day with £167 a year in the middle](docs/screenshots/appliance-detail.png) | ![Home 2 at 19:30 on Friday 9 January 2015 on a 24-hour dial, with a history of everything switched on and the dishwasher running](docs/screenshots/replay.png) |
| **Energy supplier** | **On a phone** |
| ![The average of 20 homes hour by hour, split by appliance group, with the evening peak shaded](docs/screenshots/supplier.png) | ![The Appliances page at phone width](docs/screenshots/phone.png) |

Nothing is simulated: every reading, time and date comes from the recordings.

Everything runs offline unless you connect an AI to ask questions (below). The Python side uses only the standard library; the page is plain HTML, CSS and JavaScript with no libraries.

## How it works

```mermaid
flowchart LR
    REFIT["REFIT recordings"] --> Pipeline["Python data preparation"]
    Pipeline --> Data["Derived JSON files"]

    subgraph Browser
        Home["Homeowner views"] <--> Agent["Optional question assistant"]
        Supplier["Supplier view"]
        Agent <--> Tools["Browser data tools"]
    end

    Data --> Home
    Data --> Supplier
    Tools --> Data
    Agent <--> Model["Chosen AI provider or local Ollama"]
    Client["MCP client"] <--> MCP["Local MCP server"]
    MCP --> Data
```

The derived JSON files are committed, so viewing the site or using the MCP
server does not require the raw REFIT recordings.

## Where the code is

- `usage/`: the Python that turns the recordings into the JSON files, and the MCP server.
  - `readings.py` reads the 8-second files and leaves out frozen stretches; `hourly.py` writes the hourly files and `hourly_files.py` reads them.
  - `days.py` finds each appliance's uses and writes the replay days; `report.py`, `appliances.py` and `supplier.py` write the other files.
  - `rules.py` holds the counting rules every figure follows (a complete day, the evening peak, how many homes or days a comparison needs); `homes.py` names each home's appliances and their groups.
  - `query.py` answers questions from the JSON files; `mcp_server.py` serves those answers to an assistant.
  - `visitor_pages.py` makes the site's reading pages from the Markdown in `docs/visitors/`, with `markdown.py`.
- `web/`: the site, one HTML file per page.
  - `js/pages/` holds each page's script; `js/components/` the header and footer elements and the Ask drawer.
  - `js/lib/` is shared: the charts (`chart.js`, `chart-bars.js`, `chart-clock.js`, `chart-spectrum.js`), the same counting rules as `rules.py` (`rules.js`), weeks and months (`periods.js`), a day's power over time (`series.js`), and formats, dates and the electricity price.
  - `js/lib/ask/` is the in-page assistant: its tools, its loop and the AI providers.
  - `css/tokens.css` holds the design tokens; `css/components/` the shared styles; `css/pages/` each page's own.
  - `og-card.html` draws the link-preview image, `og-image.png`, from real figures.
- `tests/`: Python tests, and JavaScript tests in `tests/js/`.

## Run it

```sh
# 1. Hourly energy for every home (needs the unpacked REFIT CSVs)
python3 -m usage.hourly --src path/to/CLEAN_REFIT_081116

# 2. Pick a week in each replay home and write the day files (needs step 1 and data/raw/CLEAN_House{2,19,9}.csv.gz)
python3 -m usage.days

# 3. Summarise all 20 homes for the supplier view (needs step 1)
python3 -m usage.supplier

# 4. Summarise every recorded day of the replay homes for the report (needs data/raw/CLEAN_House{2,19,9}.csv.gz)
python3 -m usage.report

# 5. Per-appliance pages and the comparison across homes (needs steps 1 and 4)
python3 -m usage.appliances

# 6. The reading pages, after editing docs/visitors/*.md (the HTML is committed; a test fails if it is stale)
python3 -m usage.visitor_pages

# 7. View
python3 -m http.server --directory web 8000   # then open http://localhost:8000

# Tests
python3 -m unittest discover -s tests -t .
node --test 'tests/js/*.test.mjs'   # the in-page assistant, weeks and months, and the replay's sums (Node 22+)
```

GitHub Actions runs these Python and JavaScript tests on pushes and pull requests, and publishes `web/` to GitHub Pages when they pass on `main`.

## Ask on the page, with your own AI

Every homeowner page has an **Ask about this home** button. It opens a drawer where you can ask questions in plain words, such as "Could the dishwasher run at a cheaper time?". You connect the AI yourself:

- **Your own key** for Anthropic (Claude Haiku 5.5 by default), OpenAI or OpenRouter. The browser sends the request straight to that provider, so nothing is hosted. The key stays only in memory while the page is open and is never persisted.
- **Ollama on your own computer** (`gpt-oss:20b` by default), with no key. Nothing leaves your machine.

The model can only act through seven tools (`web/js/lib/ask/tools.js`) that read the same JSON files as the pages: appliance costs at your price, when an appliance runs, the same appliance in other homes, a home over any dates, one day (with every use on replay days), and all 20 homes compared. It is told to take every number from a tool, and each answer lists what it looked up. Nothing is sent until you connect an AI and ask.

![The Ask drawer on the dishwasher's page, answered by gpt-oss:20b running in Ollama, with the lookup it made](docs/screenshots/ask.png)

The answer above is a real one from `gpt-oss:20b` in Ollama on the developer's computer; its figures (41% of uses starting before the evening peak, 32% in it, 26% after, and 47p a use) come from the `appliance_timing` lookup shown under it.

## Ask an AI assistant (MCP server)

`usage/mcp_server.py` is a small [Model Context Protocol](https://modelcontextprotocol.io) server, so an assistant such as Claude can answer questions about the homes by calling tools on the real data. It uses only the Python standard library, runs on your machine (the assistant starts it; nothing is hosted), and reads the committed files in `web/data`, so it works right after cloning.

| Tool | What it answers |
|---|---|
| `list_homes` | Which homes exist, what each had monitored, which days have detail |
| `get_day` | One day of one home: kWh, how much was recorded, each appliance's kWh and runs (with run times on replay days) |
| `get_period` | A week or month, compared with the one before |
| `rank_periods` | Weeks or months ranked by the average complete day, for the whole home or one appliance |
| `appliance_usage` | One appliance between two dates: kWh, runs, Wh per run, busiest days |
| `all_homes_by_hour` | The average home's power by hour across all 20 homes, by appliance group |
| `compare_homes` | All 20 homes side by side, with each one's share in the evening peak |
| `appliance_costs` | A home's appliances ranked by cost a year at a price you give (33p per kWh if you don't): uses, cost per use, idle draw |
| `appliance_timing` | When one appliance runs: its average day by hour, by weekday, and how many uses start before, in and after the evening peak |
| `compare_appliance` | One appliance against the same kind in every REFIT home that had one |

**Claude Code:** open this folder; the project's `.mcp.json` offers the server (approve it when asked). Or add it yourself from this folder:

```sh
claude mcp add appliance-usage -- python3 -m usage.mcp_server
```

**Claude Desktop:** add this to its `claude_desktop_config.json`, with the path to your copy:

```json
{
  "mcpServers": {
    "appliance-usage": {
      "command": "python3",
      "args": ["-m", "usage.mcp_server"],
      "env": { "PYTHONPATH": "/path/to/appliance-usage" }
    }
  }
}
```

Then ask, for example, "Which week did home 9 use its electric heater most?" [docs/mcp-example.md](docs/mcp-example.md) shows two real sessions. The server tells the assistant to state only numbers a tool returned and to mention days that were only partly recorded.

## Data

This project uses **REFIT: Electrical Load Measurements (cleaned)**: whole-home and individual appliance power, read about every 8 seconds, in 20 homes in the Loughborough area (UK) between 2013 and 2015.

- Source: <https://pureportal.strath.ac.uk/en/datasets/refit-electrical-load-measurements-cleaned/>
- DOI: [10.15129/9ab14b0e-19ac-4279-938f-27f643078cec](https://doi.org/10.15129/9ab14b0e-19ac-4279-938f-27f643078cec)
- Licence: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)

Citation:

> Murray, D., Stankovic, L. & Stankovic, V. An electrical load measurements dataset of United Kingdom households from a two-year longitudinal study. *Scientific Data* 4, 160122 (2017). https://doi.org/10.1038/sdata.2016.122

The raw data is not included in this repository. Changes made to the data: the page files in `web/data/` keep three homes (2, 19 and 9) and seven days each, chosen by `usage.days` as the most complete and active week; each day keeps only the readings where power changed by 5 W or more, plus the on/off periods found in each appliance. `web/data/report_<home>.json` holds, for every recorded day of the three replay homes, how much of the day was recorded, the whole home's energy, and each appliance's energy, number of uses and the energy of those uses. `web/data/appliances_<home>.json` holds each appliance's averages over the complete days: energy a day, uses a week, energy per use, idle draw, and when it runs by weekday and hour. `web/data/appliance_types.json` holds, for each kind of appliance, its energy a day in every REFIT home with at least 30 complete days that had one monitored; a home with two of a kind counts once, with their energy added. `web/data/supplier.json` holds, for all 20 homes, average power by hour of day per appliance group and each home's average daily energy, from complete hours only (at least 54 minutes of readings). Appliance names come from the dataset's readme, without brands or models. These derived files are shared under the same CC BY 4.0 licence. The REFIT authors are not connected with this project and do not endorse it.

## Limits

- Only the appliances the study plugged monitors into are named; everything else (lights, showers, cookers) shows only in the whole-home line.
- On/off periods are found with a simple rule (15 W above the appliance's standby level), so a few short blips or joined runs are possible. A use still running at midnight counts once, on the day it started; the replay still shows each day from midnight to midnight.
- Times are UK clock time, as recorded. The day the clocks go forward has 23 hours. On the night they go back, the files hold two hours of readings under one hour's times, so that day counts an hour short.
- In the supplier view, appliance groups only count monitored plugs, so they are a lower bound; "not on a monitored plug" is the whole-home meter minus the plugs (never below zero). Every home counts the same however long it was recorded.
- Twenty homes in one area of the UK, recorded 2013–2015, is a small sample: the supplier view shows how this kind of data answers a supplier's questions, not figures for any real customer base.
- The evening peak, 16:00–19:00, is the "red band" many UK distribution network operators use for their highest charges; bands differ by region and change over time.
- Sometimes the recording froze and repeated one reading for minutes or hours (one day in home 2 shows the dishwasher at exactly 2163 W for ten hours). Every page treats any stretch where every channel repeats exactly for 10 minutes or more as missing data.
- Days less than 90% recorded are shown in grey in the report and left out of its averages; period totals include them, so a period with grey days reads low. A week is compared with the one before only when both have at least 4 complete days, and a month when both have at least 10.
- Comparing an appliance across homes needs at least 3 homes that had that kind monitored.
- The homes are anonymous; no location beyond the Loughborough area is known, so there is no map.

## Licence

- Code: MIT, see [LICENSE](LICENSE).
- Data and the derived files in `web/data/`: CC BY 4.0, from REFIT (see Data).
