const sessionValues = new Map<string, unknown>();

export const marketStorage: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

/** Compare the exact persisted snapshot before replacing a market record. */
export class GuardedMarketStore<T> {
  private raw: string | null = null;
  private available = true;
  private unreadable = false;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'>;
  private readonly key: string;
  private readonly parse: (value: unknown) => T;
  value: T;
  get sessionOnly() { return !this.available || this.unreadable; }

  constructor(
    storage: Pick<Storage, 'getItem' | 'setItem'>,
    key: string,
    parse: (value: unknown) => T,
    fallback: () => T,
  ) {
    this.storage = storage;
    this.key = key;
    this.parse = parse;
    this.value = sessionValues.has(key) ? parse(structuredClone(sessionValues.get(key))) : fallback();
    if (sessionValues.has(key)) {
      this.available = false;
      this.unreadable = true;
    } else {
      this.reload();
    }
  }

  reload(): boolean {
    try {
      const raw = this.storage.getItem(this.key);
      const value = this.parse(raw === null ? null : JSON.parse(raw));
      this.raw = raw;
      this.value = value;
      sessionValues.delete(this.key);
      this.available = true;
      this.unreadable = false;
      return true;
    } catch {
      // A failed read or parse must never permit an overwrite of unknown bytes.
      this.available = false;
      this.unreadable = true;
      return false;
    }
  }

  write(next: T): 'saved' | 'conflict' | 'session' {
    if (this.unreadable) {
      this.value = next;
      sessionValues.set(this.key, structuredClone(next));
      return 'session';
    }
    let current: string | null;
    try {
      current = this.storage.getItem(this.key);
    } catch {
      this.available = false;
      this.unreadable = true;
      this.value = next;
      sessionValues.set(this.key, structuredClone(next));
      return 'session';
    }
    if (this.available && current !== this.raw) return 'conflict';
    // Never copy a session-only value over a disk value we could not previously read.
    if (!this.available) return 'conflict';
    const encoded = JSON.stringify(next);
    try {
      this.storage.setItem(this.key, encoded);
    } catch {
      this.available = false;
      this.unreadable = true;
      this.value = next;
      sessionValues.set(this.key, structuredClone(next));
      return 'session';
    }
    this.value = next;
    sessionValues.delete(this.key);
    this.raw = encoded;
    return 'saved';
  }
}
