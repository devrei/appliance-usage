// @ts-check
// Small statistics shared by the pages and the Ask tools.

/** The middle value (the mean of the two middle ones when the count is even); NaN for an empty list. */
export function median(values) {
  const s = [...values].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
