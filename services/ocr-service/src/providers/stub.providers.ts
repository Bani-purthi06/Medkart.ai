import type { OcrProvider } from './types';

// Placeholders behind the same interface: Veryfi needs an API contract, the custom CNN needs a trained model.
function notAvailable(name: string, reason: string): OcrProvider {
  return {
    name,
    extract: async () => {
      throw new Error(`OCR provider "${name}" is not available: ${reason}`);
    }
  };
}

export const veryfiProvider = notAvailable('veryfi', 'no API credentials configured');
export const customCnnProvider = notAvailable('custom-cnn', 'no trained model in ai/models/ocr-cnn');
