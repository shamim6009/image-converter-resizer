import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Languages,
  Loader2,
  ScanText,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { SourceAsset } from '../types/image';
import type { OcrState } from '../hooks/useOcr';
import { OCR_LANGUAGES, countWords } from '../lib/ocr';
import { downloadBlob } from '../lib/download';

const MAX_LANGUAGES = 3;

interface TextPanelProps {
  sources: SourceAsset[];
  activeSource: SourceAsset | null;
  selectedIds: Set<string>;
  ocr: OcrState;
  disabled: boolean;
  onCopied: (message: string) => void;
}

function textFile(text: string): Blob {
  return new Blob([text.endsWith('\n') ? text : `${text}\n`], { type: 'text/plain;charset=utf-8' });
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function TextPanel({ sources, activeSource, selectedIds, ocr, disabled, onCopied }: TextPanelProps) {
  const { languages, setLanguages, results, errors, job, extract, cancel, updateText } = ocr;
  const [copied, setCopied] = useState(false);
  const selected = sources.filter((source) => selectedIds.has(source.id));
  const extractedCount = sources.filter((source) => results[source.id]).length;
  const active = activeSource ? results[activeSource.id] : undefined;
  const activeError = activeSource ? errors[activeSource.id] : undefined;
  const activeRunning = job.running && activeSource?.id === job.currentId;
  const overall = job.total > 0 ? Math.round(((job.done + job.percent / 100) / job.total) * 100) : 0;
  const locked = disabled || job.running;

  useEffect(() => setCopied(false), [activeSource?.id, active?.text]);

  const toggleLanguage = (code: string) => {
    if (languages.includes(code)) {
      if (languages.length > 1) setLanguages(languages.filter((item) => item !== code));
    } else if (languages.length < MAX_LANGUAGES) {
      setLanguages([...languages, code]);
    }
  };

  const copyActive = async () => {
    if (!active) return;
    const ok = await copyText(active.text);
    setCopied(ok);
    onCopied(ok ? 'Text copied to the clipboard.' : 'Copy failed. Select the text and copy it manually.');
  };

  const downloadActive = () => {
    if (!active || !activeSource) return;
    downloadBlob(textFile(active.text), `${activeSource.baseName}.txt`);
  };

  const downloadAll = () => {
    const parts = sources
      .filter((source) => results[source.id])
      .map((source) => `===== ${source.name} =====\n\n${results[source.id].text}`);
    if (parts.length) downloadBlob(textFile(parts.join('\n\n\n')), 'extracted-text.txt');
  };

  const stageLabel =
    job.stage === 'model'
      ? `Loading the language model… ${job.percent}%`
      : `Reading text ${Math.min(job.done + 1, job.total)} of ${job.total}… ${job.percent}%`;

  return (
    <section className="background-panel ocr-panel" aria-labelledby="ocr-title">
      <div className="bulk-head">
        <div>
          <span className="section-kicker">OCR</span>
          <h2 id="ocr-title">
            <ScanText size={19} aria-hidden="true" />
            Image to Text
          </h2>
        </div>
        <span className="background-privacy">
          <ShieldCheck size={15} aria-hidden="true" />
          Runs on your device
        </span>
      </div>

      <div className="ocr-languages" role="group" aria-labelledby="ocr-lang-label">
        <span id="ocr-lang-label" className="ocr-languages-label">
          <Languages size={15} aria-hidden="true" />
          Text language <small>(up to {MAX_LANGUAGES})</small>
        </span>
        <div className="ocr-chips">
          {OCR_LANGUAGES.map((language) => {
            const on = languages.includes(language.code);
            const full = !on && languages.length >= MAX_LANGUAGES;
            return (
              <button
                key={language.code}
                type="button"
                className={`ocr-chip ${on ? 'is-active' : ''}`}
                aria-pressed={on}
                disabled={job.running || full}
                onClick={() => toggleLanguage(language.code)}
              >
                {on ? <Check size={13} aria-hidden="true" /> : null}
                {language.label}
              </button>
            );
          })}
        </div>
      </div>

      {job.running ? (
        <div className="job-progress" aria-live="polite">
          <div className="job-progress-text">
            <span>
              <Loader2 className="spin" size={16} aria-hidden="true" />
              {stageLabel}
            </span>
            <span>{job.currentName}</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.max(4, overall)}%` }} />
          </div>
          {job.total > 1 ? (
            <div className="job-actions">
              <button type="button" className="button button-secondary small" onClick={cancel}>
                <XCircle size={16} aria-hidden="true" />
                Stop after this image
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="bulk-actions">
        <button
          type="button"
          className="button button-primary"
          disabled={locked || !activeSource}
          onClick={() => activeSource && void extract([activeSource.id])}
        >
          <ScanText size={17} aria-hidden="true" />
          {active ? 'Extract again' : 'Extract text'}
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={locked || selected.length === 0}
          onClick={() => void extract(selected.map((source) => source.id))}
        >
          Extract from selected ({selected.length})
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={locked || sources.length === 0}
          onClick={() => void extract(sources.map((source) => source.id))}
        >
          Extract from all ({sources.length})
        </button>
        {extractedCount > 1 ? (
          <button type="button" className="button button-secondary zip-button" disabled={job.running} onClick={downloadAll}>
            <Download size={16} aria-hidden="true" />
            Download all text ({extractedCount})
          </button>
        ) : null}
      </div>

      {activeSource ? (
        <div className="ocr-result">
          <div className="ocr-preview">
            <img src={activeSource.thumbnailUrl} alt={`Preview of ${activeSource.name}`} />
            <span className="ocr-preview-name" title={activeSource.name}>
              {activeSource.name}
            </span>
          </div>

          <div className="ocr-output">
            {active ? (
              <>
                <div className="ocr-output-head">
                  <div className="bulk-stats">
                    <span className="stat muted">{countWords(active.text)} words</span>
                    <span className="stat muted">{active.text.length} characters</span>
                    <span className={`stat ${active.confidence >= 70 ? 'success' : 'muted'}`}>
                      {active.confidence}% confidence
                    </span>
                  </div>
                  <div className="ocr-output-actions">
                    <button type="button" className="button button-secondary small" onClick={() => void copyActive()}>
                      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button type="button" className="button button-secondary small" onClick={downloadActive}>
                      <Download size={15} aria-hidden="true" />
                      .txt
                    </button>
                  </div>
                </div>
                <textarea
                  className="ocr-textarea"
                  value={active.text}
                  onChange={(event) => activeSource && updateText(activeSource.id, event.target.value)}
                  aria-label={`Text extracted from ${activeSource.name}`}
                  spellCheck={false}
                  dir="auto"
                  placeholder="No text was found in this image."
                />
              </>
            ) : (
              <div className="ocr-empty">
                {activeRunning ? (
                  <Loader2 className="spin" size={26} aria-hidden="true" />
                ) : (
                  <FileText size={26} aria-hidden="true" />
                )}
                <p>
                  {activeRunning
                    ? 'Reading the text in this image…'
                    : activeError
                      ? activeError
                      : 'Click "Extract text" to pull the words out of this image. You can edit, copy or download them after.'}
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <p className="bulk-hint">
        {sources.length === 0
          ? 'Upload a screenshot, scan, photo of a document or any image with text, then extract it in one click.'
          : 'Works best on clear, straight, high-contrast text. Pick every language that appears in the image. The first run downloads the language model (a few MB per language), so it takes a little longer.'}
      </p>
    </section>
  );
}
