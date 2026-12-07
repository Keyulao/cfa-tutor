# CFA Tutor

CFA Tutor is a personal, AI-powered study assistant for reviewing CFA questions and concepts. It provides clear English explanations using the terminology found on the CFA exam.

## Features

- Next.js App Router and TypeScript
- OpenAI Responses API
- Multimodal screenshot and question understanding
- OpenAI File Search and Vector Store curriculum retrieval
- English CFA tutoring using standard exam terminology
- Markdown, tables, and KaTeX formula rendering
- Persistent browser-local chat history using IndexedDB
- Bounded multi-turn context with transparent curriculum source labels
- AI-assisted Mistake Notebook extraction with an editable review step
- Local notebook search, topic/error filters, review status, editing, and deletion
- Ten optional CFA Level I demo questions for project presentation

## Environment setup

Copy `.env.example` to `.env.local` and configure these server-side values:

```bash
OPENAI_API_KEY=
CFA_VECTOR_STORE_ID=
```

Never commit `.env.local` or actual credentials.

## One-time curriculum ingestion

The curriculum source files are private and are not included in this repository. If you have your own authorized copies, place the ten expected PDFs in the parent workspace's `课程` directory using their original filenames, configure `OPENAI_API_KEY`, and run:

```bash
npm run ingest:curriculum
```

The command validates all ten PDFs, creates or safely reuses the project's OpenAI vector store, uploads only missing files, waits for indexing, and writes `CFA_VECTOR_STORE_ID` to the git-ignored `.env.local` file. It is deliberately separate from `npm run dev`, so PDFs are not uploaded when the application starts.

## Run locally

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Checks

```bash
npm run lint
npm test
npm run build
```

Round 1 baseline evidence and factual implementation decisions are recorded in
[`docs/round-1/baseline-and-evaluation.md`](docs/round-1/baseline-and-evaluation.md) and
[`docs/round-1/decision-log.md`](docs/round-1/decision-log.md).

Round 2 evidence and decisions are recorded in
[`docs/round-2/evaluation.md`](docs/round-2/evaluation.md) and
[`docs/round-2/decision-log.md`](docs/round-2/decision-log.md).
