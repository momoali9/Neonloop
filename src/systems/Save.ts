// src/systems/Save.ts
const KEY = "neon-loop-v1";
type Bag = Record<string, any>;

type StorageLike = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  clear(): void;
};

let storage: StorageLike = window.localStorage; // default fallback
let cache: Bag = {};

// --- Init CrazyGames Data if available ---
export async function SaveInit() {
  const w = window as any;

  if (w.CrazyGames && w.CrazyGames.SDK) {
    try {
      await w.CrazyGames.SDK.init();
      const dataModule = w.CrazyGames.SDK.data as StorageLike;

      if (dataModule) {
        storage = dataModule;

        // migrate local progress if cloud is empty
        const localRaw = window.localStorage.getItem(KEY);
        const cloudRaw = storage.getItem(KEY);
        if (localRaw && !cloudRaw) {
          storage.setItem(KEY, localRaw);
        }
      }
    } catch (e) {
      console.warn("CrazyGames SDK init failed, falling back to localStorage:", e);
    }
  }

  loadCache();
}

function loadCache() {
  try {
    cache = JSON.parse(storage.getItem(KEY) || "{}");
  } catch {
    cache = {};
  }
}

function persist() {
  storage.setItem(KEY, JSON.stringify(cache));
}

// --- Public API ---
const Save = {
  get<T>(k: string, d: T): T {
    return (k in cache ? (cache[k] as T) : d);
  },
  set<T>(k: string, v: T) {
    cache[k] = v;
    persist();
  },
  clear() {
    cache = {};
    storage.removeItem(KEY);
  },
};

export default Save;
