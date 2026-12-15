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

export type BookShelfReorderPayload = {
  bookID: string;
  fromShelfID: string;
  toShelfID: string;
  toIndex: number;
};

type BookLike = { BookID: string; ShelfID?: string | null };

/**
 * Single shared reorder for spine + list: same-shelf uses classic arrayMove;
 * cross-shelf splices the book into the target at the insertion index.
 * Returns null when the payload is a no-op or the book is missing.
 */
export function reorderBooksByShelf<T extends BookLike>(
  booksByShelf: Record<string, T[]>,
  payload: BookShelfReorderPayload,
): Record<string, T[]> | null {
  const fromList = booksByShelf[payload.fromShelfID] ?? [];
  const fromIndex = fromList.findIndex((b) => b.BookID === payload.bookID);
  if (fromIndex < 0) return null;

  if (payload.fromShelfID === payload.toShelfID) {
    const reordered = arrayMove(fromList, fromIndex, payload.toIndex);
    if (reordered === fromList) return null;
    return {
      ...booksByShelf,
      [payload.toShelfID]: reordered.map((b) => ({
        ...b,
        ShelfID: payload.toShelfID,
      })),
    };
  }

  const source = [...fromList];
  const [moved] = source.splice(fromIndex, 1);
  if (!moved) return null;
  const target = [...(booksByShelf[payload.toShelfID] ?? [])];
  const insertAt = Math.max(0, Math.min(payload.toIndex, target.length));
  target.splice(insertAt, 0, { ...moved, ShelfID: payload.toShelfID });
  return {
    ...booksByShelf,
    [payload.fromShelfID]: source,
    [payload.toShelfID]: target,
  };
}
