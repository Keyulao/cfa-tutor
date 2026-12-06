import type { ApiChatMessage, Message } from "@/lib/chat-types";

export const MAX_API_MESSAGES = 40;
export const MAX_CONTEXT_IMAGES = 12;
export const MAX_CONTEXT_IMAGE_BYTES = 24 * 1024 * 1024;

type PreparedContext = {
  messages: ApiChatMessage[];
  omittedMessageCount: number;
};

export function prepareApiContext(messages: Message[]): PreparedContext {
  const eligibleMessages = messages.filter(
    (message) => !message.error && Boolean(message.text?.trim() || message.images?.length),
  );
  const selected: ApiChatMessage[] = [];
  let imageCount = 0;
  let imageBytes = 0;
  let omittedMessageCount = 0;

  for (let index = eligibleMessages.length - 1; index >= 0; index -= 1) {
    if (selected.length >= MAX_API_MESSAGES) {
      omittedMessageCount += index + 1;
      break;
    }

    const message = eligibleMessages[index];
    const images = message.images ?? [];
    const nextImageBytes = images.reduce((total, image) => total + image.size, 0);
    const imagesFit =
      imageCount + images.length <= MAX_CONTEXT_IMAGES &&
      imageBytes + nextImageBytes <= MAX_CONTEXT_IMAGE_BYTES;

    if (images.length && !imagesFit && !message.text?.trim()) {
      omittedMessageCount += 1;
      continue;
    }

    const apiMessage: ApiChatMessage = {
      role: message.role,
      content: message.text ?? "",
    };

    if (images.length && imagesFit) {
      apiMessage.images = images.map((image) => ({
        name: image.name,
        type: image.type,
        size: image.size,
        dataUrl: image.src,
      }));
      imageCount += images.length;
      imageBytes += nextImageBytes;
    } else if (images.length) {
      omittedMessageCount += 1;
    }

    selected.push(apiMessage);
  }

  const chronologicalMessages = selected.reverse();
  if (chronologicalMessages[0]?.role === "assistant") {
    chronologicalMessages.shift();
    omittedMessageCount += 1;
  }

  return { messages: chronologicalMessages, omittedMessageCount };
}
