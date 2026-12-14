/**
 * Classic list reorder: move the item at `fromIndex` so it lands at
 * insertion slot `toIndex` in the *original* list (`0..length`).
 * Only that item moves; relative order of the rest is preserved.
 */
export function arrayMove<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex < 0 || fromIndex >= list.length) return list;
  const to = Math.max(0, Math.min(toIndex, list.length));
  // Dropping on self (before or after half) is a no-op.
  if (fromIndex === to || fromIndex + 1 === to) return list;

  const next = [...list];
  const [item] = next.splice(fromIndex, 1);
  if (item === undefined) return list;
  const insertAt = fromIndex < to ? to - 1 : to;
  next.splice(insertAt, 0, item);
  return next;
}
