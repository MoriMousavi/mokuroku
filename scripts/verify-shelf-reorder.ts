/**
 * Scripted verification of list-only shelf book reorder (Path 2).
 * Spine view is display-only; list uses explicit insert-before indices.
 * Run: pnpm exec tsx scripts/verify-shelf-reorder.ts
 */
import { arrayMove, reorderBooksByShelf } from "../src/lib/array-move";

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

check("arrayMove: first → last (drop on end slot)", () => {
  const next = arrayMove(ABCDE, 0, 5);
  assert(ids(next) === "B,C,D,E,A", ids(next));
});

check("arrayMove: last → first (drop on index 0)", () => {
  const next = arrayMove(ABCDE, 4, 0);
  assert(ids(next) === "E,A,B,C,D", ids(next));
});

check("arrayMove: adjacent forward (A onto C = before index 2)", () => {
  // Explicit insert-before: drop A(0) on C(2) → toIndex 2
  const next = arrayMove(ABCDE, 0, 2);
  assert(ids(next) === "B,A,C,D,E", ids(next));
});

check("arrayMove: adjacent swap via before next-next", () => {
  // B after C: drop B(1) on D(3) → toIndex 3
  const next = arrayMove(ABCDE, 1, 3);
  assert(ids(next) === "A,C,B,D,E", ids(next));
});

check("arrayMove: adjacent swap backward (C before B)", () => {
  const next = arrayMove(ABCDE, 2, 1);
  assert(ids(next) === "A,C,B,D,E", ids(next));
});

check("arrayMove: drop on self (same index) no-op", () => {
  const next = arrayMove(ABCDE, 2, 2);
  assert(next === ABCDE, "should return same ref");
});

check("arrayMove: drop on next row (before next) no-op", () => {
  const next = arrayMove(ABCDE, 2, 3);
  assert(next === ABCDE, "should return same ref");
});

check("arrayMove: mid → mid (C before E → index 4)", () => {
  const next = arrayMove(ABCDE, 2, 4);
  assert(ids(next) === "A,B,D,C,E", ids(next));
});

check("arrayMove: mid → mid (D before B → index 1)", () => {
  const next = arrayMove(ABCDE, 3, 1);
  assert(ids(next) === "A,D,B,C,E", ids(next));
});

check("arrayMove: only dragged book moves; others keep relative order", () => {
  const next = arrayMove(ABCDE, 0, 3);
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

check("reorderBooksByShelf: cross-shelf insert before index", () => {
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

check("list top→bottom maps to spine right→left (shared SortOrder array)", () => {
  // List indices 0..n-1 === spine RTL visual order (right→left).
  const afterListReorder = arrayMove(ABCDE, 0, 5); // first→last in list
  assert(ids(afterListReorder) === "B,C,D,E,A", ids(afterListReorder));
  // Spine displays the same array: rightmost=B ... leftmost=A
  assert(afterListReorder[0]!.BookID === "B", "spine rightmost");
  assert(afterListReorder[4]!.BookID === "A", "spine leftmost");
});

check("explicit index: drop on row uses row index as toIndex (no geometry)", () => {
  // Simulates list UI: drop payload carries data-index of target row only.
  const fromIndex = 4; // E
  const targetRowIndex = 0; // drop onto A → insert before A
  const next = arrayMove(ABCDE, fromIndex, targetRowIndex);
  assert(ids(next) === "E,A,B,C,D", ids(next));
});

check("explicit index: end slot toIndex === length", () => {
  const fromIndex = 1; // B
  const endSlot = ABCDE.length;
  const next = arrayMove(ABCDE, fromIndex, endSlot);
  assert(ids(next) === "A,C,D,E,B", ids(next));
});

console.log(`\n${passed} checks passed.`);
