import { cleanOcrText } from './postprocess/clean-text';
import { customCnnProvider, veryfiProvider } from './providers/stub.providers';
import { tesseractProvider } from './providers/tesseract.provider';
import type { OcrProvider } from './providers/types';

const providers: Record<string, OcrProvider> = {
  tesseract: tesseractProvider,
  veryfi: veryfiProvider,
  'custom-cnn': customCnnProvider
};

export function getOcrProvider(name = process.env.OCR_PROVIDER ?? 'tesseract'): OcrProvider {
  const provider = providers[name];
  if (!provider) throw new Error(`Unknown OCR provider "${name}"`);
  return provider;
}

export interface ReadResult {
  provider: string;
  rawText: string;
  cleanedText: string;
  confidence: number;
}

export async function readPrescriptionImage(image: Buffer, provider: OcrProvider = getOcrProvider()): Promise<ReadResult> {
  const { text, confidence } = await provider.extract(image);
  return { provider: provider.name, rawText: text, cleanedText: cleanOcrText(text), confidence };
}

export { cleanOcrText } from './postprocess/clean-text';
export type { OcrProvider, OcrResult } from './providers/types';
