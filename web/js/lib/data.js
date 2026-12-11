// @ts-check
// The JSON files in web/data, written by the Python side (usage/). Each is fetched once per page
// and shared: switching back to a home, or the Ask drawer reading what the page already loaded,
// costs nothing. A missing file fails loudly with its name instead of as a JSON parse error.

const files = new Map();

/**
 * The parsed contents of data/<file>, e.g. loadData('homes.json'). Each file's shape is a type in
 * data-types.js (Report, ApplianceFile, ...): name it in a type comment where the result is used.
 * @param {string} file
 * @returns {Promise<any>}
 */
export function loadData(file) {
  if (!files.has(file)) {
    files.set(file, fetch(`data/${file}`).then(r => {
      if (!r.ok) throw new Error(`data/${file}: ${r.status} ${r.statusText}`);
      return r.json();
    }));
  }
  return files.get(file);
}
