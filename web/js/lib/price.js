// @ts-check
// The electricity price that turns energy into money. REFIT has no prices, so this is an input the
// visitor can change; it is kept in this browser only (localStorage), never sent anywhere.

/** Pence per kWh used until the visitor sets their own. */
export const DEFAULT_P = 33;
export const DEFAULT_SOURCE = "Ofgem's average price-cap unit rate from 1 January 2027 (Great Britain, Direct Debit), rounded";

const KEY = 'appliance-usage.price-p';
const ok = p => Number.isFinite(p) && p > 0 && p < 500;

/** The price in pence per kWh. */
export function price() {
  try {
    const p = parseFloat(localStorage.getItem(KEY) ?? '');
    return ok(p) ? p : DEFAULT_P;
  } catch { return DEFAULT_P; }
}

/** Keep a new price; anything that is not a sensible price goes back to the default. */
export function setPrice(p) {
  try {
    if (ok(p)) localStorage.setItem(KEY, String(p));
    else localStorage.removeItem(KEY);
  } catch { /* storage blocked: the price still applies until the page closes */ }
}

/** Energy in kWh as pounds at the current price. */
export const cost = kwh => kwh * price() / 100;

/** The sentence under the price box: which price the costs use and how to change it. */
export function priceNote() {
  const p = price();
  return p === DEFAULT_P
    ? `Costs use ${DEFAULT_P}p per kWh: ${DEFAULT_SOURCE}. Change it to your own rate above; it stays in this browser.`
    : `Costs use your price of ${p}p per kWh. Clear the box to go back to ${DEFAULT_P}p (${DEFAULT_SOURCE}).`;
}

/** Shows the current price in the box and keeps what the visitor types, then calls onChange. */
export function wirePriceInput(input, onChange) {
  input.value = price();
  input.addEventListener('change', () => { setPrice(parseFloat(input.value)); input.value = price(); onChange(); });
}
