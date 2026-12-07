import type { ConversationSummary, StoredConversation } from "@/lib/chat-types";
import { CONVERSATION_STORE, runStoreRequest } from "@/lib/indexed-db";

export async function listConversationSummaries(): Promise<ConversationSummary[]> {
  const conversations = await runStoreRequest<StoredConversation[]>(CONVERSATION_STORE, "readonly", (store) =>
    store.getAll(),
  );
  return conversations
    .map(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt }))
    .sort((left, right) => right.updatedAt - left.updatedAt);
}

export function getConversation(id: string) {
  return runStoreRequest<StoredConversation | undefined>(CONVERSATION_STORE, "readonly", (store) => store.get(id));
}

export function saveConversation(conversation: StoredConversation) {
  return runStoreRequest<IDBValidKey>(CONVERSATION_STORE, "readwrite", (store) => store.put(conversation));
}

export function deleteConversation(id: string) {
  return runStoreRequest<undefined>(CONVERSATION_STORE, "readwrite", (store) => store.delete(id));
}
