import { describe, expect, it } from 'vitest';
import { OCR_LANGUAGES, cleanOcrText, countWords } from '../ocr';

describe('cleanOcrText', () => {
  it('trims trailing spaces and collapses blank lines', () => {
    expect(cleanOcrText('Hello   \r\nworld\t\n\n\n\nNext line  \n')).toBe('Hello\nworld\n\nNext line');
  });

  it('returns an empty string for whitespace-only output', () => {
    expect(cleanOcrText('  \n\n \n')).toBe('');
  });
});

describe('countWords', () => {
  it('counts words across lines, including non-Latin scripts', () => {
    expect(countWords('one two\nthree')).toBe(3);
    expect(countWords('আমার সোনার বাংলা')).toBe(3);
    expect(countWords('   ')).toBe(0);
  });
});

describe('OCR_LANGUAGES', () => {
  it('has unique language codes and includes English and Bangla', () => {
    const codes = OCR_LANGUAGES.map((language) => language.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toContain('eng');
    expect(codes).toContain('ben');
  });
});
