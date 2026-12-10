# Appliance Usage

A real day in a real home, replayed: what was switched on, when, and how much power it used.

Pick one of three homes and one of seven real days. The replay plays the day like a video, from 1 minute to 1 hour per second, with a live clock, the whole home's power, a lane for each monitored appliance, and a history of everything switched on. Nothing is simulated: every reading, time and date comes from the recordings.

Everything runs offline. The Python side uses only the standard library; the page is plain HTML, CSS and JavaScript with no libraries.

## Run it

```sh
# 1. Hourly energy for every home (needs the unpacked REFIT CSVs)
python3 -m usage.hourly --src path/to/CLEAN_REFIT_081116

# 2. Pick a week in each replay home and write the day files (needs data/raw/CLEAN_House{2,19,9}.csv.gz)
python3 -m usage.days

# 3. View
python3 -m http.server --directory web 8000   # then open http://localhost:8000

# Tests
python3 -m unittest discover -s tests -t .
```

## Data

This project uses **REFIT: Electrical Load Measurements (cleaned)**: whole-home and individual appliance power, read about every 8 seconds, in 20 homes in the Loughborough area (UK) between 2013 and 2015.

- Source: <https://pureportal.strath.ac.uk/en/datasets/refit-electrical-load-measurements-cleaned/>
- DOI: [10.15129/9ab14b0e-19ac-4279-938f-27f643078cec](https://doi.org/10.15129/9ab14b0e-19ac-4279-938f-27f643078cec)
- Licence: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)

Citation:

> Murray, D., Stankovic, L. & Stankovic, V. An electrical load measurements dataset of United Kingdom households from a two-year longitudinal study. *Scientific Data* 4, 160122 (2017). https://doi.org/10.1038/sdata.2016.122

The raw data is not included in this repository. Changes made to the data: the page files in `web/data/` keep three homes (2, 19 and 9) and seven days each, chosen by `usage.days` as the most complete and active week; each day keeps only the readings where power changed by 5 W or more, plus the on/off periods found in each appliance. Appliance names come from the dataset's readme, without brands or models. These derived files are shared under the same CC BY 4.0 licence. The REFIT authors are not connected with this project and do not endorse it.

## Limits

- Only the appliances the study plugged monitors into are named; everything else (lights, showers, cookers) shows only in the whole-home line.
- On/off periods are found with a simple rule (15 W above the appliance's standby level), so a few short blips or joined runs are possible.
- The homes are anonymous; no location beyond the Loughborough area is known, so there is no map.

## Licence

- Code: MIT, see [LICENSE](LICENSE).
- Data and the derived files in `web/data/`: CC BY 4.0, from REFIT (see Data).
