import { sql } from "drizzle-orm";
import { db, dbDriver } from "../src/lib/db";

async function main() {
  const tableRows = await db.execute(
    sql`select table_name as name from information_schema.tables where table_schema = 'public' order by table_name`,
  );
  const tables = tableRows.rows as Array<{ name: string }>;
  console.log("driver", dbDriver);
  console.log("tables", tables.map((t) => t.name).join(", "));

  const columnRows = await db.execute(
    sql`select column_name as name from information_schema.columns where table_schema = 'public' and table_name = 'Books'`,
  );
  const bookCols = columnRows.rows as Array<{ name: string }>;
  for (const col of [
    "WorkKind",
    "BookTypeID",
    "Characters",
    "PlotSummary",
    "ReaderTakeaways",
  ]) {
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
    "StoredImages",
    "BookTypes",
  ]) {
    if (!tables.some((t) => t.name === name)) throw new Error(`missing ${name}`);
  }
  console.log("social tables ok");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
