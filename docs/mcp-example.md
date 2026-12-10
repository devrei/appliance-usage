# Asking questions through the MCP server

Two real sessions with Claude Code (version 2.1.340), recorded on 10 December 2026. Claude could use only this
project's MCP tools. The questions, tool calls and answers below are copied from the session logs; the
tool results are left out to keep this short (call the same tools to see them).

Both sessions ran before two later data fixes, so the same questions now give slightly different figures:
frozen readings were removed from the all-homes data (the tool no longer adds that caveat), and the short
blips after a washing or dishwasher programme no longer count as runs (session 1's 19 dishwasher runs are now 9).

Started with:

```sh
claude -p --mcp-config .mcp.json --strict-mcp-config --allowedTools "mcp__appliance-usage" "<question>"
```

## Session 1

Model: `claude-opus-5-5`

**Question:** Using the appliance-usage tools: in home 2, how did the week of 5 January 2015 compare with the week before, and what used the most energy that week?

**Tool calls:**

- `get_period(home=2, period='week', date='2015-01-05')`
- `get_period(home=2, period='week', date='2014-12-29')`

**Answer:**

> **Home 2 used more electricity in the week of 5 January 2015 than in the week before.** I'm comparing average complete days because two days that week are missing data.
>
> | | 29 Dec – 4 Jan | 5 – 11 Jan |
> |---|---|---|
> | Average complete day | 12.41 kWh | **16.56 kWh** (+33.4%) |
> | Complete days | 7 of 7 | 5 of 7 |
> | Recorded total | 86.89 kWh | 107.34 kWh |
> | Busiest complete day | 3 Jan (30.40 kWh) | 10 Jan (18.06 kWh) |
>
> **Data gaps:** only 86.5% of 5 January and 46.6% of 6 January was recorded. The real total for the week was probably higher than 107.34 kWh, and the average leaves those two days out.
>
> **The week before was very uneven.** 31 December and 1 January used only about 2.4 kWh each, which looks like the house was empty. 3 January then hit 30.40 kWh. The week of 5 January was much steadier, at 14.7–18.1 kWh on each complete day.
>
> **What used the most energy, 5 – 11 January:**
> - **Unmonitored load: 78.61 kWh.** Most of the home's electricity didn't go through any appliance with its own meter.
> - **Dishwasher: 13.02 kWh.** This was the biggest monitored appliance, with 19 runs against 7 the week before (5.26 kWh).
> - **Fridge-freezer: 5.65 kWh**, running in the background all the time.
> - **Kettle: 5.29 kWh** from 71 boils, up from 32 boils (2.67 kWh) the week before.
> - Washing machine 2.66 kWh. Everything else was under 1 kWh each.
>
> Much of the rise came from the dishwasher, the kettle and the microwave (29 uses against 11) being used more often. That fits a household back in its normal routine after the holidays.

## Session 2

Model: `claude-opus-5-5`

**Question:** Using the appliance-usage tools: across all 20 homes in winter, what makes up the evening peak, and which three homes use the largest share of their electricity in it?

**Tool calls:**

- `all_homes_by_hour(season='winter')`
- `compare_homes(season='winter')`

**Answer:**

> **Seven-tenths of the winter evening peak (16:00–19:00) is electricity that no monitored plug records.** Of the plugs that are monitored, washing and drying is the largest group. The three homes that use the largest share of their electricity in the peak are 17, 7 and 9.
>
> ## What makes up the winter evening peak (average across all 20 homes)
>
> The tool gives each group's watts for each hour. I averaged the 16:00, 17:00 and 18:00 hours and worked out the percentages myself. My averages add up to the tool's evening peak figure of 872 W.
>
> | Group | Avg watts, 16:00–19:00 | Share of peak |
> |---|---|---|
> | Not on a monitored plug | 622 | 71% |
> | Washing and drying | 87 | 10% |
> | Screens and computers | 57 | 7% |
> | Fridges and freezers | 54 | 6% |
> | Small cooking | 45 | 5% |
> | Heaters and fans | 5 | <1% |
> | Other plugs | 3 | <1% |
>
> - **Not on a monitored plug** is almost certainly things like lighting, ovens, hobs and electric showers. The data can't confirm that, because none of them was monitored. This group nearly doubles at the start of the evening, from 368 W at 15:00 to 686 W at 17:00.
> - **18:00 is the busiest hour** of the day, with 943 W per home. An average home uses 13.53 kWh a day in winter.
> - **Washing and drying:** the tool reports 0.262 kWh of it in the peak, out of 1.692 kWh a day. That is 15.5% of washing and drying, and about 10% of the peak. Washing keeps rising after the peak and is highest at 19:00, at 127 W.
> - **Small cooking** rises to 54 W at 18:00. **Screens** keep rising until about 20:00.
> - **Heaters and fans** add almost nothing to the evening peak. They draw more overnight, around 30 W between 01:00 and 02:00.
>
> ## Homes with the largest share of their winter electricity in the evening peak
>
> | Rank | Home | Share in 16:00–19:00 | kWh/day | Winter days recorded |
> |---|---|---|---|---|
> | 1 | **17** | 26.8% | 12.08 | 89 |
> | 2 | **7** | 25.5% | 17.14 | 142 |
> | 3 | **9** | 23.3% | 16.18 | 126 |
>
> Homes 13 (22.6%) and 10 (22.5%) are only just behind. These three hours are 12.5% of the day, so a home with completely even use would score 12.5%. The top three use roughly twice that. At the other end, homes 11 (10.7%), 1 (11.6%) and 8 (12.0%) are close to even use.
>
> **Caveats:**
> - The tool says these hourly summaries still include some frozen readings.
> - The homes have different numbers of complete winter days, from 74 to 145. Home 17's top rank rests on 89 days.
> - Home 7 is the only one of the top three that is also a heavy user. Home 17 is below the winter median of 13.3 kWh/day, so its high share comes from when it uses power, not from using a lot of it.
