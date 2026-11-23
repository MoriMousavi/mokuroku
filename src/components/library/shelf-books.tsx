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

function shouldLieFlat(book: ShelfBookVisual, index: number, total: number) {
  if (total < 5) return false;
  let hash = index * 17;
  for (let i = 0; i < book.Title.length; i++) {
    hash = (hash * 13 + book.Title.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 7 === 0;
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
      {books.map((book, index) => {
        const flat = shouldLieFlat(book, index, books.length);
        return (
          <li
            key={book.BookID}
            className={cn(
              "shelf-book",
              dense ? "shelf-book--spine" : "shelf-book--cover",
              flat && "is-flat",
              coverTone(book.Title),
            )}
            title={`${book.Title} — ${book.Author}`}
          >
            {dense && !flat ? (
              <span className="shelf-book__spine-title">{book.Title}</span>
            ) : (
              <span className="shelf-book__face-mark" aria-hidden />
            )}
          </li>
        );
      })}
    </ul>
  );
}
