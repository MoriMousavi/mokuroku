import {
  ensureGenreCatalog,
  listGenreCatalog,
  resolveLegacyGenreTokens,
} from "../src/lib/genres";

async function main() {
  await ensureGenreCatalog();
  const first = await listGenreCatalog({ includeInactive: true });
  const genreCount = first.reduce((n, g) => n + g.Genres.length, 0);
  console.log("groups", first.length, "genres", genreCount);
  console.log(first.map((g) => `${g.Title}:${g.Genres.length}`).join(" | "));

  await ensureGenreCatalog();
  const second = await listGenreCatalog({ includeInactive: true });
  const genreCount2 = second.reduce((n, g) => n + g.Genres.length, 0);
  console.log("after reseed groups", second.length, "genres", genreCount2);
  if (first.length !== second.length || genreCount !== genreCount2) {
    throw new Error("seed not idempotent");
  }

  const resolved = await resolveLegacyGenreTokens([
    "romance",
    "معمایی",
    "fantasy",
    "unknown_xyz",
  ]);
  console.log(
    "legacy resolve",
    resolved.map((g) => `${g.GenreID}=${g.Title}`).join(", "),
  );

  if (first.length !== 4 || genreCount !== 30) {
    throw new Error(`unexpected seed size ${first.length}/${genreCount}`);
  }
  console.log("OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
