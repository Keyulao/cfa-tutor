import OpenAI from "openai";
import type {
  EasyInputMessage,
  Response,
  ResponseInput,
  ResponseInputContent,
} from "openai/resources/responses/responses";
import { CFA_SYSTEM_INSTRUCTIONS, OPENAI_MODEL } from "@/lib/openai-config";
import { hasValidImageSignature, SUPPORTED_IMAGE_TYPES } from "@/lib/image-validation";
import { stripInternalCitationMarkers } from "@/lib/response-formatting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  images?: ChatImage[];
};

type ChatImage = {
  name: string;
  type: string;
  size: number;
  dataUrl: string;
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_IMAGES_PER_MESSAGE = 4;
const MAX_IMAGES_PER_CONVERSATION = 12;
const MAX_REQUEST_BYTES = 36 * 1024 * 1024;

function curriculumSourceLabel(filename: string) {
  const match = filename.match(/^cfa-program2026L1V(\d+)\.pdf$/i);
  return match ? `CFA Level I 2026 · Volume ${Number(match[1])}` : filename;
}

function getRetrievedCurriculumSources(response: Response) {
  const filenames = new Set<string>();

  for (const item of response.output) {
    if (item.type !== "message") continue;
    for (const content of item.content) {
      if (content.type !== "output_text") continue;
      for (const annotation of content.annotations) {
        if (annotation.type === "file_citation") {
          filenames.add(annotation.filename);
        }
      }
    }
  }

  return [...filenames]
    .map((filename) => ({ label: curriculumSourceLabel(filename) }))
    .sort((left, right) => {
      const leftVolume = Number(
        left.label.match(/Volume (\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER,
      );
      const rightVolume = Number(
        right.label.match(/Volume (\d+)/)?.[1] ?? Number.MAX_SAFE_INTEGER,
      );
      return leftVolume - rightVolume || left.label.localeCompare(right.label);
    });
}

function parseImageDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return null;

  const padding = match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0;
  const bytes = Buffer.from(match[2], "base64");
  return {
    type: match[1],
    bytes: Math.floor((match[2].length * 3) / 4) - padding,
    signatureIsValid: hasValidImageSignature(bytes, match[1]),
  };
}

function isChatImage(value: unknown): value is ChatImage {
  if (!value || typeof value !== "object") return false;

  const image = value as Record<string, unknown>;
  if (
    typeof image.name !== "string" ||
    image.name.length === 0 ||
    image.name.length > 255 ||
    typeof image.type !== "string" ||
    !SUPPORTED_IMAGE_TYPES.has(image.type) ||
    typeof image.size !== "number" ||
    typeof image.dataUrl !== "string"
  ) {
    return false;
  }

  const parsed = parseImageDataUrl(image.dataUrl);
  return Boolean(
    parsed &&
      parsed.type === image.type &&
      parsed.bytes > 0 &&
      parsed.bytes <= MAX_IMAGE_BYTES &&
      parsed.signatureIsValid &&
      image.size === parsed.bytes,
  );
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;

  const message = value as Record<string, unknown>;
  const contentIsValid =
    typeof message.content === "string" && message.content.length <= 20_000;
  const imagesAreValid =
    message.images === undefined ||
    (Array.isArray(message.images) &&
      message.images.length <= MAX_IMAGES_PER_MESSAGE &&
      message.images.every(isChatImage));
  const hasContent =
    contentIsValid &&
    ((message.content as string).trim().length > 0 ||
      (Array.isArray(message.images) && message.images.length > 0));

  return (
    (message.role === "user" || message.role === "assistant") &&
    contentIsValid &&
    imagesAreValid &&
    hasContent &&
    (message.role === "user" || message.images === undefined)
  );
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).origin !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-origin chat requests are not allowed." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return Response.json({ error: "The chat request is too large." }, { status: 413 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const vectorStoreId = process.env.CFA_VECTOR_STORE_ID;

  if (!apiKey || apiKey === "PASTE_YOUR_KEY_HERE") {
    return Response.json(
      { error: "The OpenAI API key is not configured. Check .env.local." },
      { status: 500 },
    );
  }

  if (!vectorStoreId) {
    return Response.json(
      { error: "The CFA curriculum knowledge base is not configured." },
      { status: 500 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The request body is not valid JSON." }, { status: 400 });
  }

  const messages =
    body && typeof body === "object" && Array.isArray((body as { messages?: unknown }).messages)
      ? (body as { messages: unknown[] }).messages
      : null;

  if (!messages || messages.length === 0 || messages.length > 40 || !messages.every(isChatMessage)) {
    return Response.json({ error: "The conversation is invalid or too long." }, { status: 400 });
  }

  const conversationImages = messages.flatMap((message) => message.images ?? []);
  const totalImageBytes = conversationImages.reduce((total, image) => total + image.size, 0);

  if (
    conversationImages.length > MAX_IMAGES_PER_CONVERSATION ||
    totalImageBytes > MAX_TOTAL_IMAGE_BYTES
  ) {
    return Response.json(
      { error: "The conversation exceeds the image count or size limit." },
      { status: 413 },
    );
  }

  try {
    const client = new OpenAI({ apiKey });
    const input: ResponseInput = messages.map((message): EasyInputMessage => {
      if (message.role === "assistant") {
        return { role: "assistant", content: message.content };
      }

      const content: ResponseInputContent[] = [
        {
          type: "input_text",
          text:
            message.content.trim() ||
            "Analyze this CFA question screenshot. Identify the question, choices, relevant information, and teach the solution using the CFA Tutor format.",
        },
        ...(message.images ?? []).map((image) => ({
          type: "input_image" as const,
          image_url: image.dataUrl,
          detail: "original" as const,
        })),
      ];

      return { role: "user", content };
    });

    const response = await client.responses.create({
      model: OPENAI_MODEL,
      instructions: CFA_SYSTEM_INSTRUCTIONS,
      input,
      tools: [
        {
          type: "file_search",
          vector_store_ids: [vectorStoreId],
          max_num_results: 8,
        },
      ],
      tool_choice: "auto",
      reasoning: { effort: "medium" },
      max_output_tokens: 4_000,
      store: false,
    });

    const reply = stripInternalCitationMarkers(response.output_text);

    if (!reply) {
      return Response.json({ error: "The model did not return a text response. Try again." }, { status: 502 });
    }

    const sources = getRetrievedCurriculumSources(response);
    return Response.json({ message: reply, sources });
  } catch (error) {
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status?: unknown }).status)
        : 500;

    if (status === 401) {
      return Response.json({ error: "The OpenAI API key is invalid." }, { status: 502 });
    }

    if (status === 429) {
      return Response.json(
        { error: "The AI service is busy or the API quota is unavailable. Try again shortly." },
        { status: 503 },
      );
    }

    return Response.json({ error: "CFA Tutor could not complete the request. Try again shortly." }, { status: 502 });
  }
}
