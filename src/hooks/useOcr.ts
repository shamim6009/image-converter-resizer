import { useCallback, useEffect, useRef, useState } from 'react';
import type { SourceAsset } from '../types/image';
import type { ToastType } from './useToasts';
import { DEFAULT_OCR_LANGUAGES, OcrEngine, type OcrStage } from '../lib/ocr';
import { toUserMessage } from '../lib/errors';

export interface OcrResult {
  text: string;
  confidence: number;
  languages: string[];
}

export interface OcrJob {
  running: boolean;
  done: number;
  total: number;
  currentId: string;
  currentName: string;
  stage: OcrStage;
  percent: number;
}

const IDLE_JOB: OcrJob = { running: false, done: 0, total: 0, currentId: '', currentName: '', stage: 'model', percent: 0 };

type Notify = (message: string, type?: ToastType) => void;

export function useOcr(sources: SourceAsset[], notify: Notify) {
  const [languages, setLanguages] = useState<string[]>(DEFAULT_OCR_LANGUAGES);
  const [results, setResults] = useState<Record<string, OcrResult>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [job, setJob] = useState<OcrJob>(IDLE_JOB);
  const engineRef = useRef<OcrEngine | null>(null);
  const cancelRef = useRef(false);

  // Drop results for images that were removed from the workspace.
  useEffect(() => {
    const ids = new Set(sources.map((source) => source.id));
    const prune = <T,>(map: Record<string, T>) => {
      const keys = Object.keys(map);
      if (keys.every((key) => ids.has(key))) return map;
      return Object.fromEntries(keys.filter((key) => ids.has(key)).map((key) => [key, map[key]]));
    };
    setResults(prune);
    setErrors(prune);
  }, [sources]);

  useEffect(
    () => () => {
      void engineRef.current?.terminate();
    },
    [],
  );

  const extract = useCallback(
    async (ids: string[]) => {
      const targets = ids
        .map((id) => sources.find((source) => source.id === id))
        .filter((source): source is SourceAsset => Boolean(source));
      if (targets.length === 0) return;
      if (!engineRef.current) engineRef.current = new OcrEngine();
      const engine = engineRef.current;
      const langs = languages.length ? languages : DEFAULT_OCR_LANGUAGES;
      cancelRef.current = false;

      let succeeded = 0;
      let failed = 0;
      for (let index = 0; index < targets.length; index += 1) {
        if (cancelRef.current) break;
        const source = targets[index];
        setJob({ running: true, done: index, total: targets.length, currentId: source.id, currentName: source.name, stage: 'model', percent: 0 });
        try {
          const output = await engine.recognize(source.file, langs, (stage, percent) =>
            setJob((current) => ({ ...current, stage, percent })),
          );
          setResults((current) => ({ ...current, [source.id]: { ...output, languages: langs } }));
          setErrors((current) => {
            if (!(source.id in current)) return current;
            const next = { ...current };
            delete next[source.id];
            return next;
          });
          succeeded += 1;
        } catch (error) {
          setErrors((current) => ({ ...current, [source.id]: toUserMessage(error) }));
          failed += 1;
        }
      }
      setJob(IDLE_JOB);

      if (failed > 0 && succeeded === 0) {
        notify(failed === 1 ? 'The text could not be read from this image.' : `Text could not be read from ${failed} images.`, 'error');
      } else if (failed > 0) {
        notify(`Extracted text from ${succeeded} images. ${failed} failed.`, 'warning');
      } else if (succeeded > 1) {
        notify(`Extracted text from ${succeeded} images.`, 'success');
      }
    },
    [languages, notify, sources],
  );

  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const updateText = useCallback((id: string, text: string) => {
    setResults((current) => (current[id] ? { ...current, [id]: { ...current[id], text } } : current));
  }, []);

  return { languages, setLanguages, results, errors, job, extract, cancel, updateText };
}

export type OcrState = ReturnType<typeof useOcr>;
