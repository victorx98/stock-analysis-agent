/**
 * Pure watchlist manipulation helpers (config/watchlist.json shape:
 * { tickers: [{ ticker, company, enabled, notes }] }).
 */

/**
 * Insert or update a watchlist entry, deduplicating by ticker (case-insensitive)
 * and preserving existing order. Does not mutate the input.
 *
 * Behavior on duplicate: existing entry keeps its position, company, and
 * enabled flag; the new note is appended to the existing notes so provenance
 * accumulates instead of being overwritten.
 *
 * @param {object} watchlist Parsed watchlist JSON.
 * @param {{ticker: string, company: string, notes?: string}} entry New entry.
 * @returns {object} New watchlist object.
 */
export function upsertWatchlistEntry(watchlist, { ticker, company, notes = '' }) {
  const upperTicker = String(ticker).toUpperCase();
  const tickers = Array.isArray(watchlist?.tickers) ? watchlist.tickers : [];
  const existingIndex = tickers.findIndex((row) => String(row.ticker).toUpperCase() === upperTicker);

  if (existingIndex === -1) {
    return {
      ...watchlist,
      tickers: [...tickers, { ticker: upperTicker, company, enabled: true, notes }]
    };
  }

  const existing = tickers[existingIndex];
  const mergedNotes = [existing.notes, notes].filter(Boolean).join(' | ');
  const updated = { ...existing, company: existing.company || company, notes: mergedNotes };
  return {
    ...watchlist,
    tickers: tickers.map((row, index) => (index === existingIndex ? updated : row))
  };
}
