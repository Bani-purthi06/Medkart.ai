import path from 'node:path';

import { createWorker } from 'tesseract.js';

import type { OcrProvider } from './types';

// Language data (~5 MB) is downloaded once on first use and kept here, outside the source tree.
const cachePath = process.env.OCR_CACHE_PATH ?? path.resolve(__dirname, '../../.tessdata');

export const tesseractProvider: OcrProvider = {
  name: 'tesseract',
  async extract(image) {
    const worker = await createWorker('eng', undefined, { cachePath });
    try {
      const { data } = await worker.recognize(image);
      return { text: data.text, confidence: data.confidence };
    } finally {
      await worker.terminate();
    }
  }
};
