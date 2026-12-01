import OpenAI from 'openai';

import { guardStructured } from '../guards/validate';
import { PRESCRIPTION_JSON_SCHEMA, PRESCRIPTION_VISION_SYSTEM_PROMPT } from '../prompts/prescription-vision';
import type { PrescriptionItem, StructuredPrescription } from '../schemas/structured';

export interface ImageReading {
  provider: string;
  transcription: string;
  // 0-100, mean of item confidences (null when nothing was found).
  confidence: number | null;
  result: StructuredPrescription;
}

export interface ImageStructurer {
  readonly name: string;
  structureImage(image: Buffer, mimeType: string): Promise<ImageReading>;
}

type ChatResponse = { choices: { message: { content: string | null; refusal?: string | null } }[] };
export type ChatCreate = (body: Record<string, unknown>) => Promise<ChatResponse>;

interface LlmItem {
  rawLine: string;
  drugName: string;
  form: PrescriptionItem['form'] | null;
  strength: string | null;
  dose: PrescriptionItem['dose'] | null;
  timesPerDay: number | null;
  asNeeded: boolean;
  frequencyText: string | null;
  durationDays: number | null;
  instructions: PrescriptionItem['instructions'] | null;
  confidence: number;
}

const orUndefined = <T>(value: T | null): T | undefined => (value === null ? undefined : value);

export function openAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

// "provider" names the service in results and errors; other OpenAI-compatible services pass their own.
export function openAiVisionStructurer(options: { model?: string; create?: ChatCreate; provider?: string } = {}): ImageStructurer {
  const model = options.model ?? process.env.OPENAI_MODEL ?? 'gpt-4.1-mini';
  const provider = options.provider ?? 'openai';
  const create: ChatCreate =
    options.create ??
    (() => {
      const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60_000, maxRetries: 2 });
      return (body) => client.chat.completions.create(body as never) as unknown as Promise<ChatResponse>;
    })();

  return {
    name: `${provider}:${model}`,
    async structureImage(image, mimeType) {
      const response = await create({
        model,
        temperature: 0,
        response_format: { type: 'json_schema', json_schema: { name: 'prescription', strict: true, schema: PRESCRIPTION_JSON_SCHEMA } },
        messages: [
          { role: 'system', content: PRESCRIPTION_VISION_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract the medicines from this prescription.' },
              { type: 'image_url', image_url: { url: `data:${mimeType};base64,${image.toString('base64')}`, detail: 'high' } }
            ]
          }
        ]
      });

      const message = response.choices[0]?.message;
      if (!message) throw new Error(`${provider} returned no answer`);
      if (message.refusal) throw new Error(`${provider} refused: ${message.refusal}`);
      if (!message.content) throw new Error(`${provider} returned an empty answer`);

      let parsed: { transcription: string[]; items: LlmItem[] };
      try {
        parsed = JSON.parse(message.content);
      } catch {
        throw new Error(`${provider} returned invalid JSON`);
      }

      const transcription = parsed.transcription.map((line) => line.trim()).filter(Boolean);
      const items: PrescriptionItem[] = parsed.items.map((item, index) => {
        const lineIndex = transcription.indexOf(item.rawLine.trim());
        return {
          lineNo: lineIndex >= 0 ? lineIndex + 1 : index + 1,
          rawLine: item.rawLine.trim(),
          drugName: item.drugName.trim(),
          form: orUndefined(item.form),
          strength: orUndefined(item.strength),
          dose: orUndefined(item.dose),
          timesPerDay: orUndefined(item.timesPerDay),
          asNeeded: item.asNeeded,
          frequencyText: orUndefined(item.frequencyText),
          durationDays: orUndefined(item.durationDays),
          instructions: orUndefined(item.instructions),
          confidence: Math.min(1, Math.max(0, item.confidence))
        };
      });

      const parsedLines = new Set(items.map((i) => i.rawLine));
      const result = guardStructured({ method: 'llm', items, unparsedLines: transcription.filter((line) => !parsedLines.has(line)) });
      const confidence = result.items.length
        ? Math.round((result.items.reduce((sum, i) => sum + i.confidence, 0) / result.items.length) * 10000) / 100
        : null;

      return { provider: `${provider}:${model}`, transcription: transcription.join('\n'), confidence, result };
    }
  };
}
