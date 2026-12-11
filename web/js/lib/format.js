// @ts-check
// Number and time formats shared by the pages.

export const DAY = 86400; // seconds

/** Hour of the day as "07:00". */
export const hh = hr => `${String(hr % 24).padStart(2, '0')}:00`;
/** Seconds since midnight as "07:30". */
export const hm = s => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
/** A duration in seconds as "1 min", "25 min" or "2 h 05 min". */
export const mins = s => s < 90 ? '1 min' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.round(s % 3600 / 60)).padStart(2, '0')} min`;
/** Power in watts as "640 W" or "2.10 kW"; null means no reading. */
export const watts = w => w == null ? 'no reading' : w >= 1000 ? `${(w / 1000).toFixed(2)} kW` : `${Math.round(w)} W`;
/** Energy given in Wh, as "75 Wh" or "1.6 kWh" (small amounts, as in one day's runs). */
export const energyWh = wh => wh >= 1000 ? `${(wh / 1000).toFixed(1)} kWh` : `${Math.round(wh)} Wh`;
/** Energy given in kWh, as "16.6 kWh" or "325 kWh" (days, weeks and months). */
export const kwh = x => x >= 100 ? `${Math.round(x)} kWh` : `${x.toFixed(1)} kWh`;
/** A share 0–1 as "11%". */
export const pct = x => `${Math.round(x * 100)}%`;
/** Money given in pounds, as "38p", "£4.30" or "£123". */
export const pounds = x => x < 1 ? `${Math.round(x * 100)}p` : x < 9.995 ? `£${x.toFixed(2)}` : `£${Math.round(x).toLocaleString('en-GB')}`;
