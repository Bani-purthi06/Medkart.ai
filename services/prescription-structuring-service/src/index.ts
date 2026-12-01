import { guardStructured } from './guards/validate';
import { parseLine } from './rule-based/parse-line';
import type { PrescriptionItem, StructuredPrescription } from './schemas/structured';

// An LLM-backed structurer can implement this later and be passed to structurePrescription.
export interface Structurer {
  structure(text: string): Promise<StructuredPrescription>;
}

export const ruleBasedStructurer: Structurer = {
  async structure(text) {
    const items: PrescriptionItem[] = [];
    const unparsedLines: string[] = [];
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line, index) => {
        const item = parseLine(line, index + 1);
        if (item) items.push(item);
        else unparsedLines.push(line);
      });
    return { method: 'rule_based', items, unparsedLines };
  }
};

export async function structurePrescription(text: string, structurer: Structurer = ruleBasedStructurer): Promise<StructuredPrescription> {
  return guardStructured(await structurer.structure(text));
}

export { parseLine } from './rule-based/parse-line';
export { openAiConfigured, openAiVisionStructurer, type ChatCreate, type ImageReading, type ImageStructurer } from './llm/openai-vision';
export { configuredImageStructurer, geminiConfigured, geminiVisionStructurer } from './llm/gemini-vision';
export type { PrescriptionItem, StructuredPrescription } from './schemas/structured';
