"use client";

import { AuthorLinks, BookLink, PublisherLinks } from "@/components/library/book-links";
import type { Messages } from "@/lib/i18n";

export type PersonBookItem = {
  BookID?: string;
  Title: string;
  Publisher?: string;
  Translator?: string;
};

function BookGroup({
  title,
  books,
  loading,
  loadingLabel,
}: {
  title: string;
  books: PersonBookItem[] | null;
  loading?: boolean;
  loadingLabel: string;
}) {
  return (
    <section className="person-detail">
      <h4 className="person-detail__title">{title}</h4>
      <div className="directory-card__books person-accordion__books">
        {loading ? (
          <p className="directory-card__status">{loadingLabel}</p>
        ) : books && books.length > 0 ? (
          <ul className="catalog-works__list">
            {books.map((book, index) => (
              <li key={book.BookID ?? `${book.Title}-${index}`}>
                {book.BookID ? (
                  <BookLink
                    bookID={book.BookID}
                    className="directory-card__book-link"
                  >
                    {book.Title}
                  </BookLink>
                ) : (
                  <span>{book.Title}</span>
                )}
                {book.Publisher?.trim() ? (
                  <>
                    {" — "}
                    <PublisherLinks names={book.Publisher} />
                  </>
                ) : null}
                {book.Translator?.trim() ? (
                  <>
                    {" — "}
                    <AuthorLinks names={book.Translator} />
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

export function PersonBookGroups({
  messages,
  loading,
  libraryBooks,
  readingQueueBooks,
  purchaseQueueBooks,
  allWorks,
}: {
  messages: Messages;
  loading: boolean;
  libraryBooks: PersonBookItem[] | null;
  readingQueueBooks: PersonBookItem[] | null;
  purchaseQueueBooks: PersonBookItem[] | null;
  allWorks: PersonBookItem[] | null;
}) {
  return (
    <>
      <BookGroup
        title={messages.personLibraryBooks}
        books={libraryBooks}
        loading={loading}
        loadingLabel={messages.personBooksLoading}
      />
      <BookGroup
        title={messages.personReadingQueueBooks}
        books={readingQueueBooks}
        loading={loading}
        loadingLabel={messages.personBooksLoading}
      />
      <BookGroup
        title={messages.personPurchaseQueueBooks}
        books={purchaseQueueBooks}
        loading={loading}
        loadingLabel={messages.personBooksLoading}
      />
      <BookGroup
        title={messages.personAllWorks}
        books={allWorks}
        loading={loading}
        loadingLabel={messages.personBooksLoading}
      />
    </>
  );
}
