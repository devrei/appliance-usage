# How the numbers are worked out

Every figure on these pages comes from real power readings, taken about every 8 seconds in 20 homes near Loughborough between 2013 and 2015. Nothing is simulated or estimated by a model. This page sets out the few rules that turn those readings into the numbers you see.

## Where the readings come from

The readings are from [REFIT Electrical Load Measurements](https://doi.org/10.15129/9ab14b0e-19ac-4279-938f-27f643078cec), a study by the University of Strathclyde. Each home had a meter on its whole supply and monitors on nine of its plugs. Anything not on a monitored plug (lights, the cooker, an electric shower) shows only in the whole home's total.

Times are UK clock time, as the homes recorded them.

## A complete day

A day counts as **complete** when at least 90% of it was recorded. Every average (an average day, energy a day, uses a week) uses complete days only.

Totals for a week or a month add up every recorded day, complete or not, so a period with gaps reads low. The weeks and months page shows days that are not complete in grey.

Two things count as missing readings rather than real ones:

- **Gaps.** When readings stop for more than 2 minutes, that time counts as missing, not as the last reading carrying on.
- **Frozen stretches.** Sometimes the recording froze and repeated the same reading on every channel; one day in home 2 shows the dishwasher at exactly 2163 W for ten hours. A stretch where every channel repeats exactly for 10 minutes or more counts as missing.

## A use

An appliance is **in use** when it draws at least 15 W more than its standby level. Its standby level is the low end of its readings that day (the reading that 10% of the day's readings fall below).

- Short pauses inside a use are joined into it: up to 90 seconds, or up to 20 minutes for appliances that run programmes (washing machines, washer-dryers, tumble dryers, dishwashers and bread makers), so a pause between washing and spinning does not count as a second use.
- Very short blips are left out, and so is anything under 50 Wh on a programme appliance: that is the door, a pump or a fan, not a programme.
- A use still running at midnight counts once, on the day it started. The day replay still shows each day from midnight to midnight.
- Fridges, freezers and other appliances that switch themselves on and off all day have no uses: they show as always on.

**Energy per use** counts only the energy drawn during uses, not standby in between. **Idle draw** is the standby level, as a typical value over all complete days.

## What it costs

Costs use one price per kWh at every hour of the day: 33p until you change it, which is about Ofgem's price cap unit rate from January 2027, rounded. Your own price stays in your browser. The standing charge is left out.

A year is 365 average days. Idle draw for a year is that many watts, all day, every day. These are today's prices applied to use recorded in 2013–2015.

## Compared with other homes

An appliance is compared with the same kind of appliance in every REFIT home that had one monitored for at least 30 complete days. Kinds are matched by name, so a "Chest freezer" and a "Freezer 2" are both freezers.

- A home with two of a kind, such as two freezers, counts once, with their energy added together.
- A comparison needs at least 3 homes; with fewer, nothing is compared.
- The **middle home** is the median: as many homes use more as use less.

A home's rank among all 20 homes uses its whole-home energy a day worked out from complete hours (at least 54 minutes recorded), the same way for every home. It can differ slightly from the home's average complete day elsewhere; for home 2 it is 11.1 kWh against 10.9 kWh.

## Weeks and months

Weeks run Monday to Sunday and months are calendar months. A week is compared with the one before only when both have at least 4 complete days, and a month only when both have at least 10. A month needs 10 complete days to get a bar in the month-by-month chart.

## The evening peak

The evening peak is 16:00 to 19:00, the "red band" in which many UK electricity network operators charge the most. Bands differ by region and change over time.

In the energy supplier view, every home counts the same however long it was recorded, and a home needs at least a week of complete hours to count in a season. Winter is December to February and summer is June to August. Appliance groups only count monitored plugs, so they are a lower bound; "not on a monitored plug" is the whole-home meter minus the plugs, never below zero.

## When the clocks change

On the day the clocks go forward there are only 23 hours. On the night they go back, the recordings hold two hours of readings under one hour's times, so that day counts an hour short.

## What it cannot tell you

> Twenty homes in one area of the UK, recorded 2013–2015, is a small sample. These pages show what this kind of data can answer, not figures for homes today or for any real customers.

The rule for finding uses is simple, so a few short blips or joined uses are possible. The homes are anonymous: nothing about where they are is known beyond the Loughborough area.
