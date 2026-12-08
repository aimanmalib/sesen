/**
 * Keys of the worker's node, kept in this browser's IndexedDB and nowhere else (PRD 5.1). Made once with fiber-js
 * randomSecretKey; a later recovery file (B4) exports them. Nothing here is sent to the server.
 */
const DB = "sesen-wallet";
const STORE = "keys";
const ID = "worker";

export interface NodeKeys {
  fiberKey: Uint8Array;
  ckbKey: Uint8Array;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
  });
}

function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = op(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result as T);
        };
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      }),
  );
}

/** The device's node keys, made with `make` on the first call and returned unchanged after that. */
export async function loadOrCreateKeys(make: () => NodeKeys): Promise<NodeKeys> {
  const found = await run<NodeKeys | undefined>("readonly", (s) => s.get(ID));
  if (found?.fiberKey && found.ckbKey) return found;
  const keys = make();
  await run("readwrite", (s) => s.put(keys, ID));
  return keys;
}
