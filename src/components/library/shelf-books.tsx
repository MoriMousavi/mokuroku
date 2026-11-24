import { cn } from "@/lib/utils";

export type ShelfBookVisual = {
  BookID: string;
  Title: string;
  Author: string;
  ShelfID?: string | null;
};

function coverTone(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  const tones = ["tone-a", "tone-b", "tone-c", "tone-d"] as const;
  return tones[Math.abs(hash) % tones.length];
}

function shortTitle(title: string, max = 28) {
  const t = title.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function ShelfBooks({ books }: { books: ShelfBookVisual[] }) {
  if (books.length === 0) {
    return <div className="shelf-books shelf-books--empty" aria-hidden />;
  }

  const dense = books.length > 4;

  return (
    <ul
      className={cn(
        "shelf-books",
        dense ? "shelf-books--dense" : "shelf-books--covers",
      )}
    >
      {books.map((book) => (
        <li
          key={book.BookID}
          className={cn(
            "shelf-book",
            dense ? "shelf-book--spine" : "shelf-book--cover",
            coverTone(book.Title),
          )}
          title={`${book.Title}${book.Author ? ` — ${book.Author}` : ""}`}
        >
          {dense ? (
            <span className="shelf-book__spine-title" lang="fa">
              {shortTitle(book.Title, 36)}
            </span>
          ) : (
            <span className="shelf-book__cover-title" lang="fa">
              {shortTitle(book.Title, 22)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
