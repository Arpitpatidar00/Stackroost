const memoryStores = new Map<string, Record<string, unknown>>();

function readStorage(file: string): Record<string, unknown> | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`stackroost_shim_${file}`);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function writeStorage(file: string, data: Record<string, unknown>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`stackroost_shim_${file}`, JSON.stringify(data));
  } catch {
    /* best-effort in browser */
  }
}

export interface BrowserStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  save(): Promise<void>;
}

/** In-memory + localStorage stand-in for `@tauri-apps/plugin-store` in DEV browser mode. */
export function loadStoreShim(file: string): BrowserStore {
  if (!memoryStores.has(file)) {
    memoryStores.set(file, readStorage(file) ?? {});
  }
  const data = memoryStores.get(file)!;
  return {
    async get<T>(key: string): Promise<T | undefined> {
      return data[key] as T | undefined;
    },
    async set(key: string, value: unknown): Promise<void> {
      data[key] = value;
    },
    async save(): Promise<void> {
      writeStorage(file, data);
    },
  };
}

/** Clear all in-memory stores (for unit tests). */
export function clearStoresShim(): void {
  memoryStores.clear();
}
