import type { MistakeRecord } from "@/lib/chat-types";
import { MISTAKE_STORE, runStoreRequest } from "@/lib/indexed-db";

export async function listMistakes() {
  const mistakes = await runStoreRequest<MistakeRecord[]>(MISTAKE_STORE, "readonly", (store) =>
    store.getAll(),
  );
  return mistakes.sort((left, right) => right.updatedAt - left.updatedAt);
}

export function saveMistake(mistake: MistakeRecord) {
  return runStoreRequest<IDBValidKey>(MISTAKE_STORE, "readwrite", (store) => store.put(mistake));
}

export function deleteMistake(id: string) {
  return runStoreRequest<undefined>(MISTAKE_STORE, "readwrite", (store) => store.delete(id));
}
