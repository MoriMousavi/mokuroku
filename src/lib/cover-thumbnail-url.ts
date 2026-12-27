export function coverThumbnailUrl(path: string): string {
  return `/api/covers/${path}?Size=Thumbnail`;
}
