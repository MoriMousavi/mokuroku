import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listGenreCatalog } from "@/lib/genres";

/** Authenticated catalog for book forms (active only unless ?all=1 for edit). */
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const includeInactive = url.searchParams.get("all") === "1";

  try {
    const groups = await listGenreCatalog({ includeInactive });
    return NextResponse.json({
      groups: groups.map((g) => ({
        GenreGroupID: g.GenreGroupID,
        Title: g.Title,
        Description: g.Description,
        IsActive: g.IsActive,
        SortOrder: g.SortOrder,
        Genres: g.Genres.map((genre) => ({
          GenreID: genre.GenreID,
          GenreGroupID: genre.GenreGroupID,
          Title: genre.Title,
          Description: genre.Description,
          IsActive: genre.IsActive,
          SortOrder: genre.SortOrder,
          BookCount: genre.BookCount,
          GroupTitle: genre.GroupTitle,
        })),
      })),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}
