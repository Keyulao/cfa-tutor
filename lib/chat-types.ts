export type ChatImage = {
  id: string;
  name: string;
  type: string;
  size: number;
  src: string;
};

export type CurriculumSource = {
  label: string;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  images?: ChatImage[];
  sources?: CurriculumSource[];
  error?: boolean;
};

export type StoredConversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
};

export type ConversationSummary = Omit<StoredConversation, "messages">;

export type ApiChatMessage = {
  role: "user" | "assistant";
  content: string;
  images?: Array<{
    name: string;
    type: string;
    size: number;
    dataUrl: string;
  }>;
};

export type EvidenceStatus = "sufficient" | "partial" | "insufficient";

export type MistakeDraft = {
  question: string;
  answerChoices: string[];
  userAnswer: string;
  correctAnswer: string;
  topic: string;
  knowledgeConcept: string;
  errorType: string;
  mistakeExplanation: string;
  formulaOrTakeaway: string;
  curriculumReferences: string[];
  evidenceStatus: EvidenceStatus;
  uncertaintyNote: string;
};

export type MistakeRecord = MistakeDraft & {
  id: string;
  createdAt: number;
  updatedAt: number;
  reviewed: boolean;
  sourceConversationId?: string;
  sourceMessageId?: string;
};
