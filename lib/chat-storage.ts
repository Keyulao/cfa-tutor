import type { ConversationSummary, StoredConversation } from "@/lib/chat-types";

const DATABASE_NAME = "cfa-tutor";
const DATABASE_VERSION = 1;
const CONVERSATION_STORE = "conversations";

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let settled = false;
    const timeout = window.setTimeout(() => {
      settled = true;
      reject(new Error("Local chat history took too long to open."));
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
        const store = database.createObjectStore(CONVERSATION_STORE, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt");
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
    request.onerror = () => fail(request.error ?? new Error("Could not open local chat history."));
    request.onblocked = () => fail(new Error("Local chat history is blocked by another tab."));
  });
}

function runRequest<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return openDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(CONVERSATION_STORE, mode);
        const request = operation(transaction.objectStore(CONVERSATION_STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Local chat history operation failed."));
        transaction.oncomplete = () => database.close();
        transaction.onerror = () => {
          database.close();
          reject(transaction.error ?? new Error("Local chat history operation failed."));
        };
      }),
  );
}

export async function listConversationSummaries(): Promise<ConversationSummary[]> {
  const conversations = await runRequest<StoredConversation[]>("readonly", (store) =>
    store.getAll(),
  );
  return conversations
    .map(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt }))
    .sort((left, right) => right.updatedAt - left.updatedAt);
}

export function getConversation(id: string) {
  return runRequest<StoredConversation | undefined>("readonly", (store) => store.get(id));
}

export function saveConversation(conversation: StoredConversation) {
  return runRequest<IDBValidKey>("readwrite", (store) => store.put(conversation));
}

export function deleteConversation(id: string) {
  return runRequest<undefined>("readwrite", (store) => store.delete(id));
}
