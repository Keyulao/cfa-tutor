import assert from "node:assert/strict";
import test from "node:test";
import { MAX_API_MESSAGES, prepareApiContext } from "../lib/chat-context.ts";
import type { ChatImage, Message } from "../lib/chat-types.ts";
import { hasValidImageSignature } from "../lib/image-validation.ts";
import { stripInternalCitationMarkers } from "../lib/response-formatting.ts";

function message(index: number): Message {
  return {
    id: String(index),
    role: index % 2 === 0 ? "user" : "assistant",
    text: `Message ${index}`,
  };
}

function image(index: number): ChatImage {
  return {
    id: `image-${index}`,
    name: `image-${index}.png`,
    type: "image/png",
    size: 1024,
    src: "data:image/png;base64,iVBORw0KGgo=",
  };
}

test("keeps recent context within the API message limit and starts with a user", () => {
  const result = prepareApiContext(Array.from({ length: 45 }, (_, index) => message(index)));
  assert.ok(result.messages.length <= MAX_API_MESSAGES);
  assert.equal(result.messages[0]?.role, "user");
  assert.ok(result.omittedMessageCount >= 5);
  assert.equal(result.messages.at(-1)?.content, "Message 44");
});

test("keeps the newest image context within the conversation image limit", () => {
  const messages: Message[] = Array.from({ length: 13 }, (_, index) => ({
    id: String(index),
    role: "user",
    images: [image(index)],
  }));
  const result = prepareApiContext(messages);
  assert.equal(result.messages.length, 12);
  assert.equal(result.omittedMessageCount, 1);
  assert.equal(result.messages[0]?.images?.[0].name, "image-1.png");
});

test("validates PNG, JPEG, and WebP signatures rather than trusting MIME alone", () => {
  assert.equal(
    hasValidImageSignature(
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      "image/png",
    ),
    true,
  );
  assert.equal(hasValidImageSignature(Uint8Array.from([0xff, 0xd8, 0xff]), "image/jpeg"), true);
  assert.equal(
    hasValidImageSignature(
      Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      "image/webp",
    ),
    true,
  );
  assert.equal(hasValidImageSignature(Uint8Array.from([0x47, 0x49, 0x46]), "image/png"), false);
});

test("removes provider citation markers without removing the answer", () => {
  const answer = "Core answer. fileciteturn0file0L1-L4\n\nMore detail 【1:2†source】";
  assert.equal(stripInternalCitationMarkers(answer), "Core answer.\n\nMore detail");
});
