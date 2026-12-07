"use client";

import {
  ChangeEvent,
  ClipboardEvent,
  DragEvent,
  KeyboardEvent,
  MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { MarkdownMessage } from "@/components/MarkdownMessage";
import { MistakeEditor } from "@/components/MistakeEditor";
import { MistakeNotebook } from "@/components/MistakeNotebook";
import { prepareApiContext } from "@/lib/chat-context";
import {
  deleteConversation,
  getConversation,
  listConversationSummaries,
  saveConversation,
} from "@/lib/chat-storage";
import type {
  ChatImage,
  ConversationSummary,
  CurriculumSource,
  Message,
  MistakeDraft,
  StoredConversation,
} from "@/lib/chat-types";
import {
  fileHasValidImageSignature,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_MESSAGE,
  MAX_MESSAGE_IMAGE_BYTES,
  SUPPORTED_IMAGE_TYPES,
} from "@/lib/image-validation";

function fileToImage(file: File): Promise<ChatImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const name = file.name || `pasted-image.${extension}`;
    reader.onload = () =>
      resolve({
        id: crypto.randomUUID(),
        name,
        type: file.type,
        size: file.size,
        src: String(reader.result),
      });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function createConversationTitle(message: Message) {
  const compactText = message.text?.replace(/\s+/g, " ").trim();
  if (compactText) return compactText.length > 42 ? `${compactText.slice(0, 42)}…` : compactText;
  return message.images?.length === 1 ? "CFA screenshot question" : "CFA image questions";
}

function formatConversationDate(timestamp: number) {
  const date = new Date(timestamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function CurriculumSources({ sources }: { sources: CurriculumSource[] }) {
  return (
    <aside className="curriculum-sources" aria-label="Curriculum sources retrieved">
      <strong>Curriculum sources retrieved</strong>
      <p>These official files were used by File Search for this response.</p>
      <ul>
        {sources.map((source) => (
          <li key={source.label}>{source.label}</li>
        ))}
      </ul>
    </aside>
  );
}

export function CfaTutor() {
  const [activeModule, setActiveModule] = useState<"tutor" | "notebook">("tutor");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [text, setText] = useState("");
  const [images, setImages] = useState<ChatImage[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [conversationTitle, setConversationTitle] = useState("New chat");
  const [conversationSummaries, setConversationSummaries] = useState<ConversationSummary[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [contextNotice, setContextNotice] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const [extractingMessageId, setExtractingMessageId] = useState("");
  const [extractionError, setExtractionError] = useState<{ messageId: string; text: string } | null>(null);
  const [mistakeDraft, setMistakeDraft] = useState<{ draft: MistakeDraft; messageId: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestInFlightRef = useRef(false);
  const requestControllerRef = useRef<AbortController | null>(null);
  const conversationEpochRef = useRef(0);
  const createdAtRef = useRef(Date.now());
  const messagesRef = useRef<Message[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const refreshConversationList = useCallback(async () => {
    const summaries = await listConversationSummaries();
    setConversationSummaries(summaries);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fallbackConversationId = crypto.randomUUID();
    setConversationId(fallbackConversationId);
    createdAtRef.current = Date.now();
    setHistoryReady(true);

    async function restoreHistory() {
      try {
        const summaries = await listConversationSummaries();
        if (cancelled) return;
        setConversationSummaries(summaries);
        const latest = summaries[0] ? await getConversation(summaries[0].id) : undefined;
        if (cancelled) return;

        if (latest && messagesRef.current.length === 0) {
          setConversationId(latest.id);
          setConversationTitle(latest.title);
          setMessages(latest.messages);
          createdAtRef.current = latest.createdAt;
        }
      } catch {
        if (cancelled) return;
        setStorageError("Local chat history is unavailable. This conversation will not persist.");
      }
    }

    void restoreHistory();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!historyReady || !conversationId || messages.length === 0 || storageError) return;

    const timeout = window.setTimeout(() => {
      const conversation: StoredConversation = {
        id: conversationId,
        title: conversationTitle,
        createdAt: createdAtRef.current,
        updatedAt: Date.now(),
        messages,
      };
      void saveConversation(conversation)
        .then(refreshConversationList)
        .catch(() => {
          setStorageError("Chat history could not be saved. Browser storage may be full.");
        });
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [conversationId, conversationTitle, historyReady, messages, refreshConversationList, storageError]);

  const addFiles = async (files: FileList | File[]) => {
    const conversationEpoch = conversationEpochRef.current;
    const selectedFiles = Array.from(files);
    if (!selectedFiles.length) return;

    const unsupportedFile = selectedFiles.find((file) => !SUPPORTED_IMAGE_TYPES.has(file.type));
    const oversizedFile = selectedFiles.find((file) => file.size > MAX_IMAGE_BYTES);

    if (unsupportedFile) {
      setAttachmentError("Only PNG, JPEG, and WebP images are supported.");
      return;
    }

    if (oversizedFile) {
      setAttachmentError("Each image must be 10 MB or smaller.");
      return;
    }

    if (images.length + selectedFiles.length > MAX_IMAGES_PER_MESSAGE) {
      setAttachmentError("You can attach up to four images per message.");
      return;
    }

    const totalBytes = [...images, ...selectedFiles].reduce((total, image) => total + image.size, 0);
    if (totalBytes > MAX_MESSAGE_IMAGE_BYTES) {
      setAttachmentError("Images in one message must total 20 MB or less.");
      return;
    }

    try {
      const signatures = await Promise.all(selectedFiles.map(fileHasValidImageSignature));
      if (signatures.some((isValid) => !isValid)) {
        setAttachmentError("One attachment does not match its declared image format.");
        return;
      }

      const nextImages = await Promise.all(selectedFiles.map(fileToImage));
      if (conversationEpochRef.current !== conversationEpoch) return;
      setImages((current) => [...current, ...nextImages]);
      setAttachmentError("");
    } catch {
      if (conversationEpochRef.current !== conversationEpoch) return;
      setAttachmentError("The image could not be read. Please choose it again.");
    }
  };

  const resetTextarea = () => {
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    });
  };

  const abortActiveRequest = () => {
    conversationEpochRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    requestInFlightRef.current = false;
    setIsThinking(false);
  };

  const requestAssistant = async (conversationMessages: Message[], conversationEpoch: number) => {
    requestInFlightRef.current = true;
    setIsThinking(true);
    const controller = new AbortController();
    requestControllerRef.current = controller;
    const context = prepareApiContext(conversationMessages);
    setContextNotice(
      context.omittedMessageCount
        ? "Some older content remains in local history but is excluded from the AI context limit."
        : "",
    );

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: context.messages }),
        signal: controller.signal,
      });
      const result = (await response.json().catch(() => ({}))) as {
        message?: string;
        sources?: CurriculumSource[];
        error?: string;
      };

      if (!response.ok || !result.message) {
        throw new Error(result.error || `CFA Tutor could not complete the request (${response.status}).`);
      }

      if (conversationEpochRef.current !== conversationEpoch) return;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: result.message,
          sources: result.sources,
        },
      ]);
    } catch (error) {
      if (
        conversationEpochRef.current !== conversationEpoch ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        return;
      }

      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text:
            error instanceof Error
              ? error.message
              : "CFA Tutor could not complete the request. Please try again.",
          error: true,
        },
      ]);
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        requestInFlightRef.current = false;
        setIsThinking(false);
        scrollToBottom();
      }
    }
  };

  const sendMessage = async () => {
    const cleanText = text.trim();
    if ((!cleanText && !images.length) || requestInFlightRef.current || !conversationId) return;
    const conversationEpoch = conversationEpochRef.current;
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      text: cleanText,
      images,
    };
    const nextMessages = [...messages, userMessage];

    if (messages.length === 0) setConversationTitle(createConversationTitle(userMessage));
    setMessages(nextMessages);
    setText("");
    setImages([]);
    setAttachmentError("");
    resetTextarea();
    scrollToBottom();
    await requestAssistant(nextMessages, conversationEpoch);
  };

  const retryMessage = (errorMessageId: string) => {
    if (requestInFlightRef.current) return;
    const errorIndex = messages.findIndex((message) => message.id === errorMessageId);
    if (errorIndex < 0) return;
    const retryMessages = messages.slice(0, errorIndex);
    setMessages(retryMessages);
    void requestAssistant(retryMessages, conversationEpochRef.current);
  };

  const extractMistake = async (assistantMessage: Message) => {
    if (extractingMessageId) return;
    const assistantIndex = messages.findIndex((message) => message.id === assistantMessage.id);
    let userMessage: Message | undefined;
    let imageContextMessage: Message | undefined;
    for (let index = assistantIndex - 1; index >= 0; index -= 1) {
      if (!imageContextMessage && messages[index].role === "user" && messages[index].images?.length) {
        imageContextMessage = messages[index];
      }
      if (!userMessage && messages[index].role === "user") {
        userMessage = messages[index];
      }
      if (userMessage && imageContextMessage) break;
    }
    if (!userMessage) {
      setExtractionError({ messageId: assistantMessage.id, text: "The related user question could not be found." });
      return;
    }

    setExtractingMessageId(assistantMessage.id);
    setExtractionError(null);
    try {
      const response = await fetch("/api/mistakes/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionText: userMessage.text ?? "",
          ...(imageContextMessage && imageContextMessage.id !== userMessage.id
            ? { questionText: `Original screenshot context: ${imageContextMessage.text || "[image only]"}\nFollow-up: ${userMessage.text || "[no text]"}` }
            : {}),
          assistantResponse: assistantMessage.text ?? "",
          curriculumReferences: assistantMessage.sources?.map((source) => source.label) ?? [],
          images: (imageContextMessage?.images ?? userMessage.images)?.map((image) => ({
            type: image.type,
            size: image.size,
            dataUrl: image.src,
          })),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { draft?: MistakeDraft; error?: string };
      if (!response.ok || !result.draft) throw new Error(result.error || "The notebook draft could not be generated.");
      setMistakeDraft({ draft: result.draft, messageId: assistantMessage.id });
    } catch (error) {
      setExtractionError({ messageId: assistantMessage.id, text: error instanceof Error ? error.message : "The notebook draft could not be generated." });
    } finally {
      setExtractingMessageId("");
    }
  };

  const startNewChat = (persistCurrent = true) => {
    if (persistCurrent && conversationId && messagesRef.current.length && !storageError) {
      void saveConversation({
        id: conversationId,
        title: conversationTitle,
        createdAt: createdAtRef.current,
        updatedAt: Date.now(),
        messages: messagesRef.current,
      })
        .then(refreshConversationList)
        .catch(() => setStorageError("Chat history could not be saved. Browser storage may be full."));
    }
    abortActiveRequest();
    setActiveModule("tutor");
    setConversationId(crypto.randomUUID());
    setConversationTitle("New chat");
    createdAtRef.current = Date.now();
    setMessages([]);
    setText("");
    setImages([]);
    setAttachmentError("");
    setContextNotice("");
    setIsDragging(false);
    setMobileSidebarOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    resetTextarea();
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: 0 });
      textareaRef.current?.focus();
    });
  };

  const openConversation = async (id: string) => {
    if (id === conversationId) {
      setMobileSidebarOpen(false);
      return;
    }
    abortActiveRequest();
    const loadEpoch = conversationEpochRef.current;
    setText("");
    setImages([]);
    setAttachmentError("");
    setContextNotice("");

    try {
      const conversation = await getConversation(id);
      if (!conversation || conversationEpochRef.current !== loadEpoch) return;
      setConversationId(conversation.id);
      setConversationTitle(conversation.title);
      setMessages(conversation.messages);
      createdAtRef.current = conversation.createdAt;
      setMobileSidebarOpen(false);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }));
    } catch {
      setStorageError("That saved conversation could not be opened.");
    }
  };

  const removeConversation = async (event: MouseEvent, id: string) => {
    event.stopPropagation();
    if (!window.confirm("Delete this chat from this browser?")) return;
    try {
      await deleteConversation(id);
      if (id === conversationId) startNewChat(false);
      await refreshConversationList();
    } catch {
      setStorageError("That conversation could not be deleted.");
    }
  };

  const handleTextareaChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    event.target.style.height = "auto";
    event.target.style.height = `${Math.min(event.target.scrollHeight, 180)}px`;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedImages = Array.from(event.clipboardData.files).filter((file) =>
      file.type.startsWith("image/"),
    );
    if (pastedImages.length) {
      if (!event.clipboardData.getData("text/plain")) event.preventDefault();
      void addFiles(pastedImages);
    }
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void addFiles(event.dataTransfer.files);
  };

  const canSend = Boolean(text.trim() || images.length) && !isThinking && historyReady;
  const composerStatus =
    attachmentError ||
    storageError ||
    contextNotice ||
    "Chats and images stay in this browser · Images are sent to AI for analysis · Enter to send";

  return (
    <div className="app-shell">
      {mobileSidebarOpen && (
        <button className="sidebar-scrim" aria-label="Close sidebar" onClick={() => setMobileSidebarOpen(false)} />
      )}

      <aside className={`sidebar ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${mobileSidebarOpen ? "sidebar-mobile-open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand-mark">C</div>
          {!sidebarCollapsed && <span className="brand-name">CFA Tutor</span>}
          <button className="sidebar-toggle desktop-only" onClick={() => setSidebarCollapsed((current) => !current)} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {sidebarCollapsed ? "›" : "‹"}
          </button>
          <button className="sidebar-toggle mobile-only" onClick={() => setMobileSidebarOpen(false)} aria-label="Close sidebar">×</button>
        </div>

        <div className="module-nav" aria-label="CFA Tutor modules">
          <button title="AI Tutor" className={activeModule === "tutor" ? "module-active" : ""} onClick={() => { setActiveModule("tutor"); setMobileSidebarOpen(false); }}><span>AI</span><span className="module-label">AI Tutor</span></button>
          <button title="Mistake Notebook" className={activeModule === "notebook" ? "module-active" : ""} onClick={() => { setActiveModule("notebook"); setMobileSidebarOpen(false); }}><span>N</span><span className="module-label">Mistake Notebook</span></button>
        </div>

        <button className="new-chat-button" onClick={() => startNewChat()} title="New chat">
          <span className="new-chat-plus">+</span>
          {!sidebarCollapsed && <span>New Chat</span>}
        </button>

        {!sidebarCollapsed && activeModule === "tutor" && (
          <nav className="conversation-history" aria-label="Chat history">
            <span className="history-label">Recent chats</span>
            {historyReady && conversationSummaries.length === 0 && <p className="history-empty">Your saved conversations will appear here.</p>}
            {conversationSummaries.map((conversation) => (
              <div className={`history-item ${conversation.id === conversationId ? "history-item-active" : ""}`} key={conversation.id}>
                <button className="history-open" onClick={() => void openConversation(conversation.id)} title={conversation.title}>
                  <strong>{conversation.title}</strong>
                  <small>{formatConversationDate(conversation.updatedAt)}</small>
                </button>
                <button className="history-delete" aria-label={`Delete ${conversation.title}`} onClick={(event) => void removeConversation(event, conversation.id)}>×</button>
              </div>
            ))}
          </nav>
        )}

        <div className="sidebar-footer">
          <div className="status-dot" />
          {!sidebarCollapsed && <span>CFA Tutor · 2026 Level I</span>}
        </div>
      </aside>

      <main className={`main-panel ${activeModule === "tutor" && isDragging ? "is-dragging" : ""}`} onDragEnter={(event) => { if (activeModule !== "tutor") return; event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => { if (activeModule === "tutor") event.preventDefault(); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }} onDrop={(event) => { if (activeModule === "tutor") handleDrop(event); }}>
        <header className="mobile-header">
          <button onClick={() => setMobileSidebarOpen(true)} aria-label="Open sidebar">☰</button>
          <span>{activeModule === "tutor" ? conversationTitle : "Mistake Notebook"}</span>
          {activeModule === "tutor" ? <button onClick={() => startNewChat()} aria-label="New chat">+</button> : <span className="mobile-header-spacer" />}
        </header>

        {activeModule === "notebook" ? <div className="notebook-scroll"><MistakeNotebook /></div> : <>
        {isDragging && <div className="drop-overlay"><div><span>+</span><strong>Drop image here</strong><small>PNG, JPEG, or WebP · up to 10 MB each</small></div></div>}

        <div className="conversation" ref={scrollRef}>
          {messages.length === 0 ? (
            <section className="empty-state">
              <div className="empty-icon">C</div>
              <h1>What did you get wrong?</h1>
              <p>{historyReady ? "Upload or paste a CFA question and let's break it down." : "Loading your local chat history…"}</p>
            </section>
          ) : (
            <div className="message-list">
              {messages.map((message) => message.role === "user" ? (
                <article className="user-message-row" key={message.id}>
                  <div className="user-message">
                    {!!message.images?.length && <div className="sent-images">{message.images.map((image) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={image.id} src={image.src} alt={image.name} />
                    ))}</div>}
                    {message.text && <p>{message.text}</p>}
                  </div>
                </article>
              ) : (
                <article className="assistant-message" key={message.id}>
                  <div className="assistant-avatar">C</div>
                  <div className={`assistant-content ${message.error ? "assistant-error" : ""}`}>
                    <MarkdownMessage>{message.text ?? ""}</MarkdownMessage>
                    {!!message.sources?.length && <CurriculumSources sources={message.sources} />}
                    {message.error && <button className="retry-button" onClick={() => retryMessage(message.id)}>Try again</button>}
                    {!message.error && message.text && <div className="save-mistake-row"><button className="save-mistake-button" disabled={Boolean(extractingMessageId)} onClick={() => void extractMistake(message)}>{extractingMessageId === message.id ? "Preparing notebook draft…" : "Save to Mistake Notebook"}</button>{extractionError?.messageId === message.id && <span role="alert">{extractionError.text}</span>}</div>}
                  </div>
                </article>
              ))}
              {isThinking && <div className="thinking-row" aria-label="CFA Tutor is analyzing the question"><div className="assistant-avatar">C</div><div className="thinking-status"><div className="thinking-dots"><span /><span /><span /></div><span>Analyzing your question…</span></div></div>}
            </div>
          )}
        </div>

        <div className="composer-zone">
          <div className="composer-wrap">
            {!!images.length && <div className="image-previews">{images.map((image) => (
              <div className="image-preview" key={image.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.src} alt={`Preview of ${image.name}`} />
                <button onClick={() => { setImages((current) => current.filter((item) => item.id !== image.id)); setAttachmentError(""); }} aria-label={`Remove ${image.name}`}>×</button>
              </div>
            ))}</div>}
            <div className="composer">
              <textarea ref={textareaRef} value={text} onChange={handleTextareaChange} onKeyDown={handleKeyDown} onPaste={handlePaste} placeholder="Paste a CFA question or describe what went wrong..." rows={1} aria-label="Message CFA Tutor" />
              <div className="composer-actions">
                <div className="left-actions">
                  <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple hidden onChange={(event) => { if (event.target.files) void addFiles(event.target.files); event.target.value = ""; }} />
                  <button className="attach-button" onClick={() => fileInputRef.current?.click()} aria-label="Attach images" title="Attach images"><span>+</span> Attach</button>
                  <span className="paste-hint">or paste an image</span>
                </div>
                <button className="send-button" onClick={() => void sendMessage()} disabled={!canSend} aria-label="Send message" title="Send message">↑</button>
              </div>
            </div>
            <p className={`privacy-note ${attachmentError || storageError ? "attachment-error" : ""}`} aria-live="polite">{composerStatus}</p>
          </div>
        </div>
        </>}

        {mistakeDraft && <MistakeEditor initial={mistakeDraft.draft} sourceConversationId={conversationId} sourceMessageId={mistakeDraft.messageId} onCancel={() => setMistakeDraft(null)} onSaved={() => { setMistakeDraft(null); setActiveModule("notebook"); }} />}
      </main>
    </div>
  );
}
