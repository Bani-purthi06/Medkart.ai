import OpenAI from 'openai';

import { openAiConfigured, openAiVisionStructurer, type ChatCreate, type ImageStructurer } from './openai-vision';

// Google serves Gemini through an OpenAI-compatible endpoint, so the same request and parsing code is reused.
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
const DEFAULT_MODEL = 'gemini-3.6-flash';

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function geminiVisionStructurer(options: { model?: string; create?: ChatCreate } = {}): ImageStructurer {
  const model = options.model ?? (process.env.GEMINI_MODEL || DEFAULT_MODEL);
  const create: ChatCreate =
    options.create ??
    (() => {
      const client = new OpenAI({ apiKey: process.env.GEMINI_API_KEY, baseURL: GEMINI_BASE_URL, timeout: 60_000, maxRetries: 2 });
      return (body) => client.chat.completions.create(body as never) as unknown as Promise<ChatResponse>;
    })();

  return openAiVisionStructurer({ model, create, provider: 'gemini' });
}

type ChatResponse = Awaited<ReturnType<ChatCreate>>;

// Gemini wins when both keys are set. Null means no vision model: OCR + rules are used.
export function configuredImageStructurer(): ImageStructurer | null {
  if (geminiConfigured()) return geminiVisionStructurer();
  return openAiConfigured() ? openAiVisionStructurer() : null;
}
