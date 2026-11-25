/** Collapse duplicate copies of the same work across libraries/shelves. */
export function workIdentityKey(params: {
  title: string;
  author?: string | null;
  isbn?: string | null;
}): string {
  const isbn = (params.isbn ?? "").replace(/\D/g, "");
  if (isbn.length >= 10) return `isbn:${isbn}`;
  const title = params.title.trim().toLocaleLowerCase("fa");
  const author = (params.author ?? "").trim().toLocaleLowerCase("fa");
  return `ta:${title}|${author}`;
}
