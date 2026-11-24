import { sqlite } from "@/lib/db";

const tables = sqlite
  .prepare(
    `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`,
  )
  .all() as Array<{ name: string }>;
console.log(
  "tables",
  tables.map((t) => t.name).join(", "),
);

const bookCols = sqlite.prepare(`PRAGMA table_info(Books)`).all() as Array<{
  name: string;
}>;
const needed = [
  "WorkKind",
  "Characters",
  "PlotSummary",
  "ReaderTakeaways",
];
for (const col of needed) {
  if (!bookCols.some((c) => c.name === col)) {
    throw new Error(`missing Books.${col}`);
  }
}
console.log("book enrichment columns ok");

for (const name of [
  "People",
  "Publishers",
  "BookLists",
  "LendingRequests",
  "BookPeople",
  "BookListItems",
]) {
  if (!tables.some((t) => t.name === name)) throw new Error(`missing ${name}`);
}
console.log("social tables ok");
