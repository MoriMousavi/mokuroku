/**
 * Per-shelf free layout: ordered blocks with orientation.
 * Stored as JSON on Shelves.LayoutJson — never pixel coordinates.
 */

export type ShelfBlockOrientation = "horizontal" | "vertical";

export type ShelfLayoutBlock = {
  BlockID: string;
  Orientation: ShelfBlockOrientation;
  SortOrder: number;
  /** BookIDs in display order within the block. */
  BookIDs: string[];
};

export type ShelfLayout = {
  Version: 1;
  Blocks: ShelfLayoutBlock[];
};

export function emptyShelfLayout(): ShelfLayout {
  return { Version: 1, Blocks: [] };
}

export function parseShelfLayout(raw: string | null | undefined): ShelfLayout {
  if (!raw?.trim()) return emptyShelfLayout();
  try {
    const parsed = JSON.parse(raw) as Partial<ShelfLayout>;
    if (!parsed || parsed.Version !== 1 || !Array.isArray(parsed.Blocks)) {
      return emptyShelfLayout();
    }
    const blocks: ShelfLayoutBlock[] = parsed.Blocks.map((b, i) => {
      const orientation: ShelfBlockOrientation =
        b?.Orientation === "vertical" ? "vertical" : "horizontal";
      return {
        BlockID: String(b?.BlockID || `block-${i}`),
        Orientation: orientation,
        SortOrder: Number.isFinite(b?.SortOrder) ? Number(b.SortOrder) : i,
        BookIDs: Array.isArray(b?.BookIDs)
          ? b.BookIDs.map((id) => String(id)).filter(Boolean)
          : [],
      };
    }).sort((a, b) => a.SortOrder - b.SortOrder);
    return { Version: 1, Blocks: blocks };
  } catch {
    return emptyShelfLayout();
  }
}

export function serializeShelfLayout(layout: ShelfLayout): string {
  const blocks = layout.Blocks.map((b, i) => ({
    ...b,
    SortOrder: i,
  }));
  return JSON.stringify({ Version: 1, Blocks: blocks });
}

/**
 * Merge live shelf books into layout blocks.
 * Books missing from layout append to a trailing horizontal block.
 */
export function materializeShelfLayout(
  layout: ShelfLayout,
  bookIDs: string[],
): ShelfLayoutBlock[] {
  const known = new Set(bookIDs);
  const placed = new Set<string>();
  const blocks: ShelfLayoutBlock[] = [];

  for (const block of layout.Blocks) {
    const ids = block.BookIDs.filter((id) => known.has(id) && !placed.has(id));
    for (const id of ids) placed.add(id);
    blocks.push({
      ...block,
      BookIDs: ids,
    });
  }

  const orphan = bookIDs.filter((id) => !placed.has(id));
  if (orphan.length > 0 || blocks.length === 0) {
    const last = blocks[blocks.length - 1];
    // Default / orphan bucket is upright (vertical). Horizontal = laid-flat.
    if (last?.Orientation === "vertical" && orphan.length > 0) {
      last.BookIDs.push(...orphan);
    } else if (orphan.length > 0 || blocks.length === 0) {
      blocks.push({
        BlockID: "default-vertical",
        Orientation: "vertical",
        SortOrder: blocks.length,
        BookIDs: orphan,
      });
    }
  }

  return blocks.map((b, i) => ({ ...b, SortOrder: i }));
}

/** Flat BookID order across blocks (display / shelf SortOrder source). */
export function flattenLayoutBookIDs(blocks: ShelfLayoutBlock[]): string[] {
  return blocks.flatMap((b) => b.BookIDs);
}

/**
 * Move a book into a target block at a local index; rebuilds all block BookIDs.
 * Removes empty source blocks except when it would leave the shelf with none.
 */
export function moveBookInLayout(
  blocks: ShelfLayoutBlock[],
  bookID: string,
  toBlockID: string,
  toIndex: number,
): ShelfLayoutBlock[] {
  const without = blocks.map((b) => ({
    ...b,
    BookIDs: b.BookIDs.filter((id) => id !== bookID),
  }));
  const targetIdx = without.findIndex((b) => b.BlockID === toBlockID);
  if (targetIdx < 0) {
    const last = without[without.length - 1];
    if (last) {
      last.BookIDs.push(bookID);
    } else {
      without.push({
        BlockID: "default-vertical",
        Orientation: "vertical",
        SortOrder: 0,
        BookIDs: [bookID],
      });
    }
  } else {
    const target = without[targetIdx]!;
    const insertAt = Math.max(0, Math.min(toIndex, target.BookIDs.length));
    target.BookIDs.splice(insertAt, 0, bookID);
  }

  const cleaned = without.filter((b) => b.BookIDs.length > 0);
  const next = cleaned.length > 0 ? cleaned : without.slice(0, 1);
  return next.map((b, i) => ({ ...b, SortOrder: i }));
}

/** Drop a block; its books merge into the previous block (or next if first). */
export function deleteLayoutBlock(
  blocks: ShelfLayoutBlock[],
  blockID: string,
): ShelfLayoutBlock[] {
  const idx = blocks.findIndex((b) => b.BlockID === blockID);
  if (idx < 0) return blocks;
  if (blocks.length <= 1) {
    return [
      {
        ...blocks[0]!,
        BlockID: blocks[0]!.BlockID,
        Orientation: blocks[0]!.Orientation,
        BookIDs: flattenLayoutBookIDs(blocks),
        SortOrder: 0,
      },
    ];
  }
  const removed = blocks[idx]!;
  const rest = blocks.filter((b) => b.BlockID !== blockID);
  const mergeInto = rest[Math.max(0, idx - 1)] ?? rest[0]!;
  const merged = rest.map((b) =>
    b.BlockID === mergeInto.BlockID
      ? { ...b, BookIDs: [...b.BookIDs, ...removed.BookIDs] }
      : b,
  );
  return merged.map((b, i) => ({ ...b, SortOrder: i }));
}

export function newLayoutBlock(
  orientation: ShelfBlockOrientation,
  sortOrder: number,
): ShelfLayoutBlock {
  return {
    BlockID: `block-${orientation}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    Orientation: orientation,
    SortOrder: sortOrder,
    BookIDs: [],
  };
}
