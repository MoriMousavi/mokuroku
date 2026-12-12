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
    if (last?.Orientation === "horizontal" && orphan.length > 0) {
      last.BookIDs.push(...orphan);
    } else if (orphan.length > 0 || blocks.length === 0) {
      blocks.push({
        BlockID: "default-horizontal",
        Orientation: "horizontal",
        SortOrder: blocks.length,
        BookIDs: orphan,
      });
    }
  }

  return blocks.map((b, i) => ({ ...b, SortOrder: i }));
}
