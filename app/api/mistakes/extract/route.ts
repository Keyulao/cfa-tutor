import OpenAI from "openai";
import type { ResponseInputContent } from "openai/resources/responses/responses";
import { hasValidImageSignature, SUPPORTED_IMAGE_TYPES } from "@/lib/image-validation";
import { isMistakeDraft } from "@/lib/mistake-utils";
import { OPENAI_MODEL } from "@/lib/openai-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ExtractionImage = {
  type: string;
  size: number;
  dataUrl: string;
};

type ExtractionBody = {
  questionText: string;
  assistantResponse: string;
  images?: ExtractionImage[];
  curriculumReferences?: string[];
};

const MAX_REQUEST_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function validImage(image: unknown): image is ExtractionImage {
  if (!image || typeof image !== "object") return false;
  const value = image as Record<string, unknown>;
  if (
    typeof value.type !== "string" ||
    !SUPPORTED_IMAGE_TYPES.has(value.type) ||
    typeof value.size !== "number" ||
    value.size <= 0 ||
    value.size > MAX_IMAGE_BYTES ||
    typeof value.dataUrl !== "string"
  ) return false;

  const match = value.dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || match[1] !== value.type) return false;
  const bytes = Buffer.from(match[2], "base64");
  return bytes.length === value.size && hasValidImageSignature(bytes, value.type);
}

function isExtractionBody(value: unknown): value is ExtractionBody {
  if (!value || typeof value !== "object") return false;
  const body = value as Record<string, unknown>;
  return (
    typeof body.questionText === "string" &&
    body.questionText.length <= 20_000 &&
    typeof body.assistantResponse === "string" &&
    body.assistantResponse.length > 0 &&
    body.assistantResponse.length <= 40_000 &&
    (body.images === undefined ||
      (Array.isArray(body.images) && body.images.length <= 4 && body.images.every(validImage))) &&
    (body.curriculumReferences === undefined ||
      (Array.isArray(body.curriculumReferences) &&
        body.curriculumReferences.length <= 12 &&
        body.curriculumReferences.every((item) => typeof item === "string" && item.length <= 255)))
  );
}

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    question: { type: "string" },
    answerChoices: { type: "array", items: { type: "string" } },
    userAnswer: { type: "string" },
    correctAnswer: { type: "string" },
    topic: { type: "string" },
    knowledgeConcept: { type: "string" },
    errorType: { type: "string" },
    mistakeExplanation: { type: "string" },
    formulaOrTakeaway: { type: "string" },
    curriculumReferences: { type: "array", items: { type: "string" } },
    evidenceStatus: { type: "string", enum: ["sufficient", "partial", "insufficient"] },
    uncertaintyNote: { type: "string" },
  },
  required: [
    "question",
    "answerChoices",
    "userAnswer",
    "correctAnswer",
    "topic",
    "knowledgeConcept",
    "errorType",
    "mistakeExplanation",
    "formulaOrTakeaway",
    "curriculumReferences",
    "evidenceStatus",
    "uncertaintyNote",
  ],
};

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).origin !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return Response.json({ error: "The extraction request is too large." }, { status: 413 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === "PASTE_YOUR_KEY_HERE" || apiKey === "[SENSITIVE]") {
    return Response.json({ error: "The OpenAI API key is not configured locally." }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The request body is not valid JSON." }, { status: 400 });
  }
  if (!isExtractionBody(body)) {
    return Response.json({ error: "The mistake extraction input is invalid." }, { status: 400 });
  }

  const sourceText = [
    `USER QUESTION OR NOTE:\n${body.questionText || "No text supplied; use the screenshot only."}`,
    `TUTOR RESPONSE:\n${body.assistantResponse}`,
    `VERIFIED CURRICULUM REFERENCES:\n${body.curriculumReferences?.join("\n") || "None available."}`,
  ].join("\n\n");
  const content: ResponseInputContent[] = [
    { type: "input_text", text: sourceText },
    ...(body.images ?? []).map((image) => ({
      type: "input_image" as const,
      image_url: image.dataUrl,
      detail: "original" as const,
    })),
  ];

  try {
    const client = new OpenAI({ apiKey });
    const response = await client.responses.create({
      model: OPENAI_MODEL,
      instructions: `Extract a proposed CFA mistake-notebook record from the supplied question and tutor response.

Accuracy rules:
- Copy the question and answer choices faithfully when visible or stated.
- Never invent missing wording, choices, the user's selected answer, or the correct answer.
- The user may be studying a concept rather than documenting a mistake. Do not assert that they made a mistake unless the evidence supports it.
- Use an empty string or empty array for unknown fields.
- Set evidenceStatus to sufficient only when the question and answer basis are clear, partial when useful details exist but something material is missing, and insufficient when a reliable record cannot be formed.
- Use uncertaintyNote to name exactly what is missing or uncertain.
- Suggest a concise standard CFA topic, knowledge concept, and error type only when supported.
- Prefer one of these error types when applicable: Concept Gap, Formula / Calculation, Misread Question, Answer Choice Trap, Application / Reasoning, Memory / Recall. Otherwise leave errorType empty.
- Preserve only curriculum references supplied by the application. Do not invent filenames or pages.
- Write concise English suitable for an editable study record.`,
      input: [{ role: "user", content }],
      text: {
        format: {
          type: "json_schema",
          name: "mistake_notebook_record",
          strict: true,
          schema,
        },
      },
      reasoning: { effort: "medium" },
      max_output_tokens: 2_000,
      store: false,
    });

    const parsed = JSON.parse(response.output_text) as unknown;
    if (!isMistakeDraft(parsed)) {
      return Response.json({ error: "The AI returned an invalid notebook draft." }, { status: 502 });
    }
    return Response.json({ draft: parsed });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 500;
    if (status === 401) return Response.json({ error: "The OpenAI API key is invalid." }, { status: 502 });
    if (status === 429) return Response.json({ error: "The AI service is busy or quota is unavailable." }, { status: 503 });
    return Response.json({ error: "The notebook draft could not be generated." }, { status: 502 });
  }
}
