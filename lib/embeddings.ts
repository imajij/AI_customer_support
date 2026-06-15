import { config } from "./config";

interface EmbeddingResponse {
  data: { embedding: number[]; index: number }[];
}

async function callOpenAI(input: string[]): Promise<number[][]> {
  const res = await fetch(`${config.openai.baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.openai.apiKey}`,
    },
    body: JSON.stringify({
      model: config.openai.embeddingModel,
      input,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`OpenAI embeddings failed (${res.status}): ${detail.slice(0, 500)}`);
  }

  const json = (await res.json()) as EmbeddingResponse;
  // Preserve input order regardless of API ordering.
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

/** Embed many texts, batched to stay within request limits. */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  if (!config.openai.apiKey) throw new Error("OPENAI_API_KEY is not set");
  const BATCH = 96;
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const slice = texts.slice(i, i + BATCH).map((t) => t.replace(/\n+/g, " ").trim() || " ");
    out.push(...(await callOpenAI(slice)));
  }
  return out;
}

/** Embed a single query. */
export async function embedQuery(text: string): Promise<number[]> {
  const [vec] = await embedBatch([text]);
  return vec;
}

/** Cosine similarity between a query vector and a stored Float32 chunk. */
export function cosineSimilarity(a: number[] | Float32Array, b: Float32Array): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
