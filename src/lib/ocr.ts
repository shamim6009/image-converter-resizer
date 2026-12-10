import type { Worker } from 'tesseract.js';
import { fileToPngBlob } from './backgroundRemoval';
import { ImageProcessingError } from './errors';

export interface OcrLanguage {
  /** Tesseract language code, e.g. `eng`. */
  code: string;
  label: string;
}

/** Languages offered in the picker. Each one downloads its own model on first use. */
export const OCR_LANGUAGES: OcrLanguage[] = [
  { code: 'eng', label: 'English' },
  { code: 'ben', label: 'Bangla (বাংলা)' },
  { code: 'hin', label: 'Hindi (हिन्दी)' },
  { code: 'ara', label: 'Arabic (العربية)' },
  { code: 'urd', label: 'Urdu (اردو)' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'por', label: 'Portuguese' },
  { code: 'ita', label: 'Italian' },
  { code: 'rus', label: 'Russian' },
  { code: 'tur', label: 'Turkish' },
  { code: 'ind', label: 'Indonesian' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'kor', label: 'Korean' },
];

export const DEFAULT_OCR_LANGUAGES = ['eng'];

/** Longest side sent to the OCR engine. Larger photos are scaled down to keep memory in check. */
const MAX_OCR_DIMENSION = 3000;

export type OcrStage = 'model' | 'recognizing';

export type OcrProgress = (stage: OcrStage, percent: number) => void;

export interface OcrOutput {
  text: string;
  /** Mean word confidence reported by the engine, 0–100. */
  confidence: number;
}

/**
 * Keeps one Tesseract worker alive for the chosen languages, so the model is
 * only loaded once per language set. Everything runs in the browser: the
 * language model is downloaded from the CDN, the image is never uploaded.
 */
export class OcrEngine {
  private worker: Worker | null = null;
  private langKey = '';
  private onProgress: OcrProgress | null = null;

  private async ensureWorker(languages: string[]): Promise<Worker> {
    const key = languages.join('+');
    if (this.worker && this.langKey === key) return this.worker;
    await this.terminate();
    const { createWorker } = await import('tesseract.js');
    this.worker = await createWorker(languages, 1, {
      logger: (message) => {
        if (!this.onProgress) return;
        const percent = Math.round((message.progress ?? 0) * 100);
        this.onProgress(message.status === 'recognizing text' ? 'recognizing' : 'model', percent);
      },
    });
    this.langKey = key;
    return this.worker;
  }

  async recognize(file: File, languages: string[], onProgress?: OcrProgress): Promise<OcrOutput> {
    this.onProgress = onProgress ?? null;
    try {
      const image = await fileToPngBlob(file, MAX_OCR_DIMENSION);
      onProgress?.('model', 0);
      const worker = await this.ensureWorker(languages.length ? languages : DEFAULT_OCR_LANGUAGES);
      const { data } = await worker.recognize(image);
      return { text: cleanOcrText(data.text), confidence: Math.round(data.confidence) };
    } catch (error) {
      if (error instanceof ImageProcessingError) throw error;
      // A failed load leaves the worker unusable; start fresh next time.
      await this.terminate();
      throw new ImageProcessingError(
        'CANVAS_FAILED',
        'The text could not be read from this image.',
        'Check your internet connection (the language model is downloaded on first use) and try again.',
      );
    } finally {
      this.onProgress = null;
    }
  }

  async terminate(): Promise<void> {
    const worker = this.worker;
    this.worker = null;
    this.langKey = '';
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // The worker is gone either way.
      }
    }
  }
}

/** Trims trailing spaces on each line and collapses runs of blank lines. */
export function cleanOcrText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}
