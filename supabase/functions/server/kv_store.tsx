import fs from "node:fs";
import path from "node:path";

const PRIMARY_DIR = path.resolve(process.cwd(), ".data");
const PRIMARY_FILE = path.join(PRIMARY_DIR, "kv_store.json");
const FALLBACK_DIR = path.join("/tmp", ".data");
const FALLBACK_FILE = path.join(FALLBACK_DIR, "kv_store.json");

const store = new Map<string, any>();
let loaded = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let useFallbackDir = false;

function readFileIntoStore(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed)) {
        store.set(k, v);
      }
      return true;
    }
  } catch (e) {
    console.log("kv_store load warning:", String(e));
  }
  return false;
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  readFileIntoStore(PRIMARY_FILE);
  // Overlay runtime fallback snapshot if it is newer or primary did not exist
  try {
    if (fs.existsSync(FALLBACK_FILE)) {
      const fbMtime = fs.statSync(FALLBACK_FILE).mtimeMs;
      const primMtime = fs.existsSync(PRIMARY_FILE) ? fs.statSync(PRIMARY_FILE).mtimeMs : 0;
      if (fbMtime >= primMtime) {
        readFileIntoStore(FALLBACK_FILE);
      }
    }
  } catch {
    // ignore stat errors
  }
}

function writeSnapshotTo(dir: string, file: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const obj: Record<string, any> = {};
  for (const [k, v] of store.entries()) {
    obj[k] = v;
  }
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj), "utf-8");
  fs.renameSync(tmp, file);
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    if (!useFallbackDir) {
      try {
        writeSnapshotTo(PRIMARY_DIR, PRIMARY_FILE);
        return;
      } catch (e) {
        useFallbackDir = true;
        console.log("kv_store primary flush fallback to /tmp:", String(e));
      }
    }
    try {
      writeSnapshotTo(FALLBACK_DIR, FALLBACK_FILE);
    } catch (e) {
      console.log("kv_store fallback flush warning:", String(e));
    }
  }, 150);
}

export const set = async (key: string, value: any): Promise<void> => {
  ensureLoaded();
  store.set(key, value);
  scheduleFlush();
};

export const get = async (key: string): Promise<any> => {
  ensureLoaded();
  return store.get(key);
};

export const del = async (key: string): Promise<void> => {
  ensureLoaded();
  store.delete(key);
  scheduleFlush();
};

export const mset = async (keys: string[], values: any[]): Promise<void> => {
  ensureLoaded();
  for (let i = 0; i < keys.length; i++) {
    store.set(keys[i], values[i]);
  }
  scheduleFlush();
};

export const mget = async (keys: string[]): Promise<any[]> => {
  ensureLoaded();
  return keys.map((k) => store.get(k)).filter((v) => v !== undefined);
};

export const mdel = async (keys: string[]): Promise<void> => {
  ensureLoaded();
  for (const k of keys) {
    store.delete(k);
  }
  scheduleFlush();
};

export const getByPrefix = async (prefix: string): Promise<any[]> => {
  ensureLoaded();
  const out: any[] = [];
  for (const [k, v] of store.entries()) {
    if (k.startsWith(prefix)) {
      out.push(v);
    }
  }
  return out;
};