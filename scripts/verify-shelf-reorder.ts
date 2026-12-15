/**
 * Scripted verification of shelf book reorder (spine + list share this).
 * Run: pnpm exec tsx scripts/verify-shelf-reorder.ts
 */
import { arrayMove, reorderBooksByShelf } from "../src/lib/array-move";
import { insertionIndexFromPoint } from "../src/lib/dnd-insertion";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

function ids(list: { BookID: string }[]) {
  return list.map((b) => b.BookID).join(",");
}

function book(id: string, shelf = "s1") {
  return { BookID: id, Title: id, ShelfID: shelf };
}

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (e) {
    console.error(`✗ ${name}`);
    throw e;
  }
}

const ABCDE = ["A", "B", "C", "D", "E"].map((id) => book(id));

check("arrayMove: first → last", () => {
  const next = arrayMove(ABCDE, 0, 5);
  assert(ids(next) === "B,C,D,E,A", ids(next));
});

check("arrayMove: last → first", () => {
  const next = arrayMove(ABCDE, 4, 0);
  assert(ids(next) === "E,A,B,C,D", ids(next));
});

check("arrayMove: adjacent swap forward (B after C)", () => {
  const next = arrayMove(ABCDE, 1, 3);
  assert(ids(next) === "A,C,B,D,E", ids(next));
});

check("arrayMove: adjacent swap backward (C before B)", () => {
  const next = arrayMove(ABCDE, 2, 1);
  assert(ids(next) === "A,C,B,D,E", ids(next));
});

check("arrayMove: drop on self (before half) no-op", () => {
  const next = arrayMove(ABCDE, 2, 2);
  assert(next === ABCDE, "should return same ref");
});

check("arrayMove: drop on self (after half) no-op", () => {
  const next = arrayMove(ABCDE, 2, 3);
  assert(next === ABCDE, "should return same ref");
});

check("arrayMove: mid → mid (C to after D → index 4)", () => {
  const next = arrayMove(ABCDE, 2, 4);
  assert(ids(next) === "A,B,D,C,E", ids(next));
});

check("arrayMove: mid → mid (D to before B → index 1)", () => {
  const next = arrayMove(ABCDE, 3, 1);
  assert(ids(next) === "A,D,B,C,E", ids(next));
});

check("arrayMove: only dragged book moves; others keep relative order", () => {
  const next = arrayMove(ABCDE, 0, 3);
  // A inserted before D: B,C,A,D,E — B before C before D before E
  assert(ids(next) === "B,C,A,D,E", ids(next));
  const rest = next.filter((b) => b.BookID !== "A").map((b) => b.BookID);
  assert(rest.join(",") === "B,C,D,E", rest.join(","));
});

check("reorderBooksByShelf: same shelf uses arrayMove", () => {
  const shelves = { s1: ABCDE };
  const next = reorderBooksByShelf(shelves, {
    bookID: "A",
    fromShelfID: "s1",
    toShelfID: "s1",
    toIndex: 5,
  });
  assert(next != null, "expected reorder");
  assert(ids(next!.s1!) === "B,C,D,E,A", ids(next!.s1!));
});

check("reorderBooksByShelf: drop on self returns null", () => {
  const shelves = { s1: ABCDE };
  const next = reorderBooksByShelf(shelves, {
    bookID: "C",
    fromShelfID: "s1",
    toShelfID: "s1",
    toIndex: 3,
  });
  assert(next === null, "expected no-op");
});

check("reorderBooksByShelf: cross-shelf insert", () => {
  const shelves = {
    s1: [book("A"), book("B")],
    s2: [book("X", "s2"), book("Y", "s2")],
  };
  const next = reorderBooksByShelf(shelves, {
    bookID: "A",
    fromShelfID: "s1",
    toShelfID: "s2",
    toIndex: 1,
  });
  assert(next != null, "expected reorder");
  assert(ids(next!.s1!) === "B", ids(next!.s1!));
  assert(ids(next!.s2!) === "X,A,Y", ids(next!.s2!));
  assert(next!.s2![1]!.ShelfID === "s2", "ShelfID updated");
});

// Spine geometry: tall narrow rects — axis MUST be x+rtl, not aspect heuristic
const spineRect = { left: 100, top: 50, width: 16, height: 80 };

check("spine RTL: pointer left of mid → after (higher index)", () => {
  const to = insertionIndexFromPoint({
    axis: "x",
    rtl: true,
    index: 2,
    rect: spineRect,
    x: 102, // left of mid 108
    y: 90, // would be "after" if wrongly using Y
  });
  assert(to === 3, `got ${to}`);
});

check("spine RTL: pointer right of mid → before (same index)", () => {
  const to = insertionIndexFromPoint({
    axis: "x",
    rtl: true,
    index: 2,
    rect: spineRect,
    x: 114, // right of mid
    y: 60, // would be "before" if wrongly using Y
  });
  assert(to === 2, `got ${to}`);
});

check("BUG REGRESSION: tall spine must NOT use Y when axis=x", () => {
  // Same X (left = after), but Y above mid — old aspect heuristic returned before
  const to = insertionIndexFromPoint({
    axis: "x",
    rtl: true,
    index: 1,
    rect: spineRect,
    x: 102,
    y: 55, // above vertical mid → old code would return index (before)
  });
  assert(to === 2, `got ${to} — Y must be ignored for spine axis=x`);
});

check("list axis=y: below mid → after", () => {
  const row = { left: 0, top: 100, width: 320, height: 48 };
  const to = insertionIndexFromPoint({
    axis: "y",
    rtl: true, // ignored for y
    index: 1,
    rect: row,
    x: 300, // far right — old wide-row heuristic would say "before" in RTL
    y: 130,
  });
  assert(to === 2, `got ${to}`);
});

check("list axis=y: above mid → before", () => {
  const row = { left: 0, top: 100, width: 320, height: 48 };
  const to = insertionIndexFromPoint({
    axis: "y",
    rtl: false,
    index: 1,
    rect: row,
    x: 10,
    y: 110,
  });
  assert(to === 1, `got ${to}`);
});

check("list top→bottom mirrors spine right→left via shared arrayMove", () => {
  // Visual: spine RTL [A]=rightmost index0 ... [E]=leftmost
  // List top→bottom [A]..[E] — same SortOrder array
  const spineOrder = arrayMove(ABCDE, 0, 5); // first→last
  const listOrder = arrayMove(ABCDE, 0, 5);
  assert(ids(spineOrder) === ids(listOrder), "orders must match");
  assert(ids(spineOrder) === "B,C,D,E,A", ids(spineOrder));
});

console.log(`\n${passed} checks passed.`);
