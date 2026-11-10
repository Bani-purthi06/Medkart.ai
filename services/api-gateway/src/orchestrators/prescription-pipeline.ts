import { resolveMedicine } from '@medcompare/normalization-service';
import { readPrescriptionImage, type ReadResult } from '@medcompare/ocr-service';
import { savePrescriptionItems, updatePrescription, type NewPrescriptionItem } from '@medcompare/persistence-service';
import {
  openAiConfigured,
  openAiVisionStructurer,
  structurePrescription,
  type ImageStructurer,
  type StructuredPrescription
} from '@medcompare/prescription-structuring-service';
import { logger } from '@medcompare/shared-utils';

export interface PipelineDeps {
  // Null when no LLM is configured; then OCR + rules are used.
  imageStructurer: ImageStructurer | null;
  ocr: (image: Buffer) => Promise<ReadResult>;
  structureText: (text: string) => Promise<StructuredPrescription>;
}

const defaultDeps = (): PipelineDeps => ({
  imageStructurer: openAiConfigured() ? openAiVisionStructurer() : null,
  ocr: (image) => readPrescriptionImage(image),
  structureText: (text) => structurePrescription(text)
});

interface Reading {
  provider: string;
  rawText: string;
  cleanedText: string;
  confidence: number | null;
  structured: StructuredPrescription;
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function readImage(image: Buffer, mimeType: string, deps: PipelineDeps): Promise<Reading> {
  if (deps.imageStructurer) {
    try {
      const reading = await deps.imageStructurer.structureImage(image, mimeType);
      return { provider: reading.provider, rawText: reading.transcription, cleanedText: reading.transcription, confidence: reading.confidence, structured: reading.result };
    } catch (error) {
      logger.warn('LLM prescription reading failed; falling back to OCR', { error: errorMessage(error) });
    }
  }

  const ocr = await deps.ocr(image);
  const structured = ocr.cleanedText ? await deps.structureText(ocr.cleanedText) : { method: 'rule_based' as const, items: [], unparsedLines: [] };
  return { provider: ocr.provider, rawText: ocr.rawText, cleanedText: ocr.cleanedText, confidence: ocr.confidence, structured };
}

// Never throws: every outcome ends up as the prescription's status.
export async function processPrescription(id: number, image: Buffer, mimeType: string, deps: PipelineDeps = defaultDeps()): Promise<void> {
  try {
    await updatePrescription(id, { status: 'ocr_processing' });
    const reading = await readImage(image, mimeType, deps);
    await updatePrescription(id, {
      status: 'structuring',
      ocrProvider: reading.provider,
      ocrConfidence: reading.confidence === null ? null : Math.round(reading.confidence * 100) / 100,
      rawText: reading.rawText,
      cleanedText: reading.cleanedText
    });

    if (!reading.cleanedText) {
      await updatePrescription(id, { status: 'failed', error: 'No readable text found in the image' });
      return;
    }

    const items: NewPrescriptionItem[] = await Promise.all(
      reading.structured.items.map(async (item) => {
        const match = await resolveMedicine(item.drugName);
        return { ...item, parseConfidence: item.confidence, medicineId: match.medicineId, matchStatus: match.status, matchScore: match.score };
      })
    );
    await savePrescriptionItems(id, items);
    await updatePrescription(id, { status: 'normalized' });
  } catch (error) {
    logger.error('prescription processing failed', { id, error: errorMessage(error) });
    await updatePrescription(id, { status: 'failed', error: errorMessage(error) }).catch(() => undefined);
  }
}

const MAX_CONCURRENT = Math.max(1, Number(process.env.PRESCRIPTION_WORKERS ?? 2));
let running = 0;
const waiting: (() => void)[] = [];

// OCR is CPU-heavy, so only a few prescriptions are processed at once; the rest wait their turn.
export function enqueuePrescription(id: number, image: Buffer, mimeType: string, deps?: PipelineDeps): Promise<void> {
  return new Promise((resolve) => {
    const start = () => {
      running++;
      processPrescription(id, image, mimeType, deps).finally(() => {
        running--;
        waiting.shift()?.();
        resolve();
      });
    };
    if (running < MAX_CONCURRENT) start();
    else waiting.push(start);
  });
}
