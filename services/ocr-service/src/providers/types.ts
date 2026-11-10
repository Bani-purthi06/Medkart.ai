export interface OcrResult {
  text: string;
  // 0-100, as reported by the engine.
  confidence: number;
}

export interface OcrProvider {
  readonly name: string;
  extract(image: Buffer): Promise<OcrResult>;
}
