type Entry<T> = { value: T; expiresAt: number };

const store = new Map<string, Entry<unknown>>();

/** Short in-memory TTL cache — cuts repeat SQLite hits on slow disks (e.g. F:). */
export function cachedQuery<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expiresAt > Date.now()) {
    return Promise.resolve(hit.value);
  }
  return loader().then((value) => {
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  });
}

export function invalidateCache(prefix?: string) {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function setCachedQuery<T>(key: string, ttlMs: number, value: T) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}
