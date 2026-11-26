/** Julian day number as used by the VVZ `W` (week) parameter. */
export function julianDay(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) throw new Error(`Invalid date "${isoDate}", expected YYYY-MM-DD`);
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== isoDate) {
    throw new Error(`Invalid date "${isoDate}"`);
  }
  return Math.floor(ms / 86_400_000) + 2_440_588;
}
