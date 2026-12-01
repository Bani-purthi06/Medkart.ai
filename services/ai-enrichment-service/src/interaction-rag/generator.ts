import OpenAI from 'openai';

import type { InteractionRecord } from '@medcompare/persistence-service';

export interface WarningGenerator {
  readonly name: string;
  generate(record: InteractionRecord): Promise<string>;
}

// Built only from stored facts, so it needs no checking and cannot invent anything.
export function templateWarning(record: InteractionRecord): string {
  return `${record.saltA} with ${record.saltB}: ${record.effect} ${record.advice} Please consult your doctor or pharmacist before making any change.`;
}

export function openAiWarningGenerator(model = process.env.OPENAI_MODEL ?? 'gpt-4.1-mini'): WarningGenerator {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 20_000, maxRetries: 1 });
  return {
    name: `openai:${model}`,
    async generate(record) {
      const response = await client.chat.completions.create({
        model,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content:
              'Rewrite the drug interaction facts in plain, calm English for a patient, in at most 3 sentences. Name both medicines exactly as given. ' +
              'Use only the facts given. Do not mention other medicines, amounts or doses, and never tell the reader to stop, change or skip anything. ' +
              'Do not call it safe. End by advising them to consult a doctor or pharmacist.'
          },
          {
            role: 'user',
            content: JSON.stringify({ medicines: [record.saltA, record.saltB], severity: record.severity, effect: record.effect, advice: record.advice })
          }
        ]
      });
      return response.choices[0]?.message.content?.trim() ?? '';
    }
  };
}
