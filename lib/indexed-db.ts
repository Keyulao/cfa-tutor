export const DATABASE_NAME = "cfa-tutor";
export const DATABASE_VERSION = 2;
export const CONVERSATION_STORE = "conversations";
export const MISTAKE_STORE = "mistakes";

export function openCfaDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let settled = false;
    const timeout = window.setTimeout(() => {
      settled = true;
      reject(new Error("Local storage took too long to open."));
    }, 2_000);
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      reject(error);
    };

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(CONVERSATION_STORE)) {
        const conversations = database.createObjectStore(CONVERSATION_STORE, { keyPath: "id" });
        conversations.createIndex("updatedAt", "updatedAt");
      }
      if (!database.objectStoreNames.contains(MISTAKE_STORE)) {
        const mistakes = database.createObjectStore(MISTAKE_STORE, { keyPath: "id" });
        mistakes.createIndex("updatedAt", "updatedAt");
        mistakes.createIndex("topic", "topic");
        mistakes.createIndex("errorType", "errorType");
        mistakes.createIndex("reviewed", "reviewed");
      }
    };
    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      window.clearTimeout(timeout);
      resolve(request.result);
    };
    request.onerror = () => fail(request.error ?? new Error("Could not open local storage."));
    request.onblocked = () => fail(new Error("Local storage is blocked by another tab."));
  });
}

export function runStoreRequest<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return openCfaDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(storeName, mode);
        const request = operation(transaction.objectStore(storeName));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Local storage operation failed."));
        transaction.oncomplete = () => database.close();
        transaction.onerror = () => {
          database.close();
          reject(transaction.error ?? new Error("Local storage operation failed."));
        };
      }),
  );
}
