// One export at a time, one retained selection. A sharing recipient leases its
// file until the system sheet finishes, even if the preview closes meanwhile.
export function createStoryPreparation<T>(dispose: (value: T) => void) {
  type Entry = { key: string; stale: boolean; users: number; value?: T; released: boolean; promise: Promise<T> };
  let current: Entry | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const cleanup = (entry: Entry) => {
    if (entry.stale && !entry.users && entry.value !== undefined && !entry.released) {
      entry.released = true; dispose(entry.value);
    }
  };
  const clear = () => { if (current) { current.stale = true; cleanup(current); current = undefined; } };
  const prepare = (key: string, build: () => Promise<T>) => {
    if (current?.key === key) return current;
    clear();
    const entry: Entry = { key, stale: false, users: 0, released: false, promise: Promise.resolve(undefined as T) };
    current = entry;
    entry.promise = queue.catch(() => {}).then(async () => {
      if (entry.stale) throw new Error('Story preparation cancelled');
      entry.value = await build(); cleanup(entry);
      return entry.value;
    }).catch(error => {
      if (current === entry) { entry.stale = true; current = undefined; }
      cleanup(entry); throw error;
    });
    queue = entry.promise.catch(() => {});
    return entry;
  };
  return {
    clear,
    isCurrent: (key: string) => current?.key === key,
    warm: (key: string, build: () => Promise<T>) => prepare(key, build).promise,
    async acquire(key: string, build: () => Promise<T>) {
      const entry = prepare(key, build); entry.users++;
      let released = false;
      const release = () => { if (!released) { released = true; entry.users--; cleanup(entry); } };
      try { return { value: await entry.promise, release }; }
      catch (error) { release(); throw error; }
    },
  };
}
