/**
 * CV / resume import for AbedonFill.
 *
 * Everything happens locally in the extension page:
 *  1. PDF text is read with the vendored PDF.js build.
 *  2. Only when the PDF has no text layer, pages are rendered and OCR'd with
 *     the vendored Tesseract.js build (loaded on demand, never at startup).
 *  3. Extracted text is mapped onto the existing canonical profile schema
 *     with lightweight regex / section heuristics.
 *
 * The result is a *suggestion*: nothing is written to the vault here. The
 * Options page puts the values into the normal profile form so the user can
 * review, edit, remove or correct every field before saving.
 *
 * This module is adapted from the reference implementation's offline
 * extraction pipeline (PDF.js + Tesseract + field regexes), reduced to the
 * field set of the primary project's profile schema.
 */

import type {
  AddressSegment,
  EducationRecord,
  ExperienceRecord,
  ProfileData,
} from '@/core/vault/canonical-schema';

/* The vendored classic scripts expose these globals on the Options page. */
declare const pdfjsLib: any;

const PDFJS_PATH = 'vendor/pdfjs/';
const TESSERACT_PATH = 'vendor/tesseract/';

const DEFAULT_MAX_FILE_BYTES = 15 * 1024 * 1024;
const DEFAULT_MAX_PAGES = 25;
const DEFAULT_OCR_MAX_PAGES = 8;

export type CvErrorCode =
  | 'invalid-type'
  | 'file-too-large'
  | 'empty-file'
  | 'pdfjs-missing'
  | 'pdf-unreadable'
  | 'no-text'
  | 'ocr-unavailable'
  | 'no-fields';

export class CvImportError extends Error {
  readonly code: CvErrorCode;

  constructor(code: CvErrorCode, message: string) {
    super(message);
    this.name = 'CvImportError';
    this.code = code;
  }
}

export type CvWarningCode = 'ocr-fallback' | 'ocr-page-cap' | 'partial-text' | 'no-education' | 'no-experience';

export interface CvImportProgress {
  stage: 'reading' | 'extracting' | 'ocr-loading' | 'ocr-rendering' | 'ocr-reading' | 'mapping';
  message: string;
  percent?: number;
}

export interface CvImportOptions {
  maxFileBytes?: number;
  maxPages?: number;
  ocrMaxPages?: number;
  onProgress?: (progress: CvImportProgress) => void;
}

export interface CvImportResult {
  fileName: string;
  suggestedLabel: string;
  method: 'text' | 'ocr';
  pageCount: number;
  /** Profile data ready to be reviewed in the normal profile form. */
  data: Partial<ProfileData>;
  /** Field keys that received a value (for the review summary). */
  detectedFields: string[];
  warnings: CvWarningCode[];
}

/* ==========================================================================
 * Generic helpers
 * ========================================================================== */

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Could not read the selected file'));
    reader.readAsArrayBuffer(file);
  });
}

function loadClassicScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-cv-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') resolve();
      else {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Could not load ${src}`)), { once: true });
      }
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.cvSrc = src;
    script.addEventListener('load', () => { script.dataset.loaded = 'true'; resolve(); }, { once: true });
    script.addEventListener('error', () => reject(new Error(`Could not load ${src}`)), { once: true });
    document.head.appendChild(script);
  });
}

function ensurePdfJs(): void {
  if (typeof pdfjsLib === 'undefined') {
    throw new CvImportError('pdfjs-missing', 'PDF.js is not loaded on this page.');
  }
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL(`${PDFJS_PATH}pdf.worker.min.js`);
  }
}

/** Runs a list of regexes in order and returns the first captured, trimmed value. */
function firstMatch(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1] && match[1].trim()) {
      return match[1]
        .trim()
        .replace(/\s{2,}/g, ' ')
        .replace(/^[,;:]+|[,;:]+$/g, '')
        .trim();
    }
  }
  return null;
}

/** Normalizes common date spellings to YYYY-MM-DD; returns null when unsure. */
export function normalizeCvDate(raw: string | null): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  m = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,})[\s,-]+(\d{4})$/);
  if (m) {
    const mon = months[m[2].slice(0, 3).toLowerCase()];
    if (mon) return `${m[3]}-${mon}-${m[1].padStart(2, '0')}`;
  }
  m = s.match(/^([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const mon = months[m[1].slice(0, 3).toLowerCase()];
    if (mon) return `${m[3]}-${mon}-${m[2].padStart(2, '0')}`;
  }
  return null;
}

function cleanValue(value: unknown, max = 120): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .replace(/^[,;:|\-\s]+|[,;:|\-\s]+$/g, '')
    .trim()
    .slice(0, max);
}

/* ==========================================================================
 * PDF text extraction
 * ========================================================================== */

export async function extractTextFromPdf(
  file: File,
  maxPages: number,
  onProgress?: (progress: CvImportProgress) => void,
): Promise<{ text: string; pageCount: number; capped: boolean }> {
  ensurePdfJs();
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  let pdf: any;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    const detail = err && ((err as Error).message || (err as Error).name) ? (err as Error).message || (err as Error).name : 'unknown PDF.js error';
    throw new CvImportError(
      'pdf-unreadable',
      `Could not open this PDF (${detail}). It may be corrupted, password-protected, or not a valid PDF.`,
    );
  }

  const pageCount: number = pdf.numPages || 0;
  const lastPage = Math.min(pageCount, maxPages);
  const pageTexts: string[] = [];
  for (let pageNum = 1; pageNum <= lastPage; pageNum++) {
    onProgress?.({
      stage: 'extracting',
      message: `Reading page ${pageNum} of ${lastPage}`,
      percent: Math.round((pageNum / lastPage) * 100),
    });
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    // PDF.js exposes hasEOL per text item; keep real line breaks so section
    // heuristics (skills, summary, experience) work on text-based CVs too.
    const parts: string[] = [];
    for (const item of textContent.items as Array<{ str?: string; hasEOL?: boolean }>) {
      parts.push(item.str || '');
      if (item.hasEOL) parts.push('\n');
    }
    const pageText = parts.join(' ').replace(/ ?\n ?/g, '\n');
    pageTexts.push(pageText);
  }
  await pdf.destroy?.();
  return { text: pageTexts.join('\n'), pageCount, capped: pageCount > maxPages };
}

/* ==========================================================================
 * OCR fallback (only for PDFs without a text layer)
 * ========================================================================== */

interface OcrWord {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  yc: number;
}

interface OcrRow {
  yc: number;
  words: OcrWord[];
}

interface RawOcrWord {
  text?: string;
  confidence?: number;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

/** Groups raw OCR word boxes into visual rows by y-position. */
export function groupWordsIntoRows(words: RawOcrWord[] | null): OcrRow[] {
  const CONFIDENCE_FLOOR = 40;
  const items: OcrWord[] = (words || [])
    .filter((w) => w.text && w.text.trim() && w.bbox)
    .filter((w) => w.confidence === undefined || w.confidence >= CONFIDENCE_FLOOR)
    .filter((w) => !/^[:;|.,]{1,2}$/.test((w.text || '').trim()))
    .map((w) => ({
      text: (w.text || '').trim(),
      x0: w.bbox!.x0,
      x1: w.bbox!.x1,
      y0: w.bbox!.y0,
      y1: w.bbox!.y1,
      yc: (w.bbox!.y0 + w.bbox!.y1) / 2,
    }));
  if (items.length === 0) return [];

  const heights = items.map((it) => it.y1 - it.y0).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 20;
  const yTolerance = Math.max(8, medianHeight * 0.6);

  items.sort((a, b) => a.yc - b.yc);
  const rows: OcrRow[] = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.yc - item.yc) <= yTolerance) {
      row.words.push(item);
      row.yc = (row.yc * (row.words.length - 1) + item.yc) / row.words.length;
    } else {
      rows.push({ yc: item.yc, words: [item] });
    }
  }
  for (const row of rows) row.words.sort((a, b) => a.x0 - b.x0);
  return rows;
}

/** Rebuilds "Label : Value" lines from OCR rows (two-column forms). */
export function rowsToLines(rows: OcrRow[], pageWidth: number): string {
  const gapThreshold = pageWidth * 0.025;
  const lines: string[] = [];
  for (const row of rows) {
    let maxGap = 0;
    let splitIndex = -1;
    for (let i = 1; i < row.words.length; i++) {
      const gap = row.words[i].x0 - row.words[i - 1].x1;
      if (gap > maxGap) {
        maxGap = gap;
        splitIndex = i;
      }
    }
    if (splitIndex > 0 && maxGap > gapThreshold) {
      const label = row.words.slice(0, splitIndex).map((w) => w.text).join(' ');
      let valueWords = row.words.slice(splitIndex);
      if (valueWords.length > 1 && valueWords[0].text.length === 1) valueWords = valueWords.slice(1);
      lines.push(`${label} : ${valueWords.map((w) => w.text).join(' ')}`);
    } else {
      lines.push(row.words.map((w) => w.text).join(' '));
    }
  }
  return lines.join('\n');
}

/** Parses a side-by-side Present/Permanent address block from OCR rows. */
function extractAddressTableFromRows(rows: OcrRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  const headerIndex = rows.findIndex((r) => {
    const t = r.words.map((w) => w.text).join(' ');
    return /present\s*address/i.test(t) && /permanent\s*address/i.test(t);
  });
  if (headerIndex === -1) return out;

  const headerRow = rows[headerIndex];
  const permanentIndex = headerRow.words.findIndex((w) => /^permanent$/i.test(w.text));
  if (permanentIndex <= 0) return out;
  const boundaryX =
    headerRow.words[permanentIndex].x0 -
    (headerRow.words[permanentIndex].x0 - headerRow.words[permanentIndex - 1].x1) / 2;

  const addrRowRegex = /^(Care\s*Of|Vill|House|District|Upazila|Post\s*Office|Post\s*Code)/i;
  const subLabelPatterns: Array<[string, RegExp]> = [
    ['district', /^District\s*[:\-]?\s*(.+)/i],
    ['upazila', /Upazila[^A-Za-z]*(?:P\.?S\.?)?\s*[:\-]?\s*(.+)/i],
    ['post', /Post\s*Office\s*[:\-]?\s*(.+)/i],
    ['postcode', /Post\s*Code\s*[:\-]?\s*(.+)/i],
    ['address', /(?:Vill\/?\s*Road\/?)(?:\s*House\/?\s*Flat)?\s*[:\-]?\s*(.+)/i],
    ['careOf', /Care\s*Of\s*[:\-]?\s*(.+)/i],
  ];

  const present: Record<string, string> = {};
  const permanent: Record<string, string> = {};
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    const rowText = row.words.map((w) => w.text).join(' ');
    if (/educat|examination/i.test(rowText)) break;
    if (!addrRowRegex.test(rowText)) continue;
    const leftText = row.words.filter((w) => w.x0 < boundaryX).map((w) => w.text).join(' ');
    const rightText = row.words.filter((w) => w.x0 >= boundaryX).map((w) => w.text).join(' ');
    for (const [key, pattern] of subLabelPatterns) {
      const left = leftText.match(pattern);
      if (left?.[1]?.trim() && !present[key]) present[key] = left[1].trim();
      const right = rightText.match(pattern);
      if (right?.[1]?.trim() && !permanent[key]) permanent[key] = right[1].trim();
    }
  }

  const pairs: Array<[string, string]> = [
    ['presentAddress', 'address'], ['presentDistrict', 'district'], ['presentUpazila', 'upazila'],
    ['presentPost', 'post'], ['presentPostcode', 'postcode'], ['presentCareOf', 'careOf'],
    ['permanentAddress', 'address'], ['permanentDistrict', 'district'], ['permanentUpazila', 'upazila'],
    ['permanentPost', 'post'], ['permanentPostcode', 'postcode'], ['permanentCareOf', 'careOf'],
  ];
  for (const [field, key] of pairs) {
    const source = field.startsWith('present') ? present : permanent;
    if (source[key]) out[field] = source[key];
  }
  return out;
}

/** Parses an education table from OCR rows using the header column anchors. */
function extractEducationTableFromRows(rows: OcrRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  const headerIndex = rows.findIndex((r) => {
    const t = r.words.map((w) => w.text).join(' ');
    return /examination/i.test(t) && /roll/i.test(t) && /result/i.test(t);
  });
  if (headerIndex === -1) return out;

  const headerWords = rows[headerIndex].words;
  const boundaries: number[] = [];
  for (let i = 1; i < headerWords.length; i++) {
    boundaries.push((headerWords[i - 1].x1 + headerWords[i].x0) / 2);
  }
  const columnNames = headerWords.map((w) => w.text.toLowerCase());

  const bucketRow = (row: OcrRow) => {
    const cells: string[][] = columnNames.map(() => []);
    for (const w of row.words) {
      let col = 0;
      while (col < boundaries.length && w.x0 >= boundaries[col]) col++;
      if (cells[col]) cells[col].push(w.text);
    }
    const cellFor = (matcher: (c: string) => boolean): string => {
      const idx = columnNames.findIndex(matcher);
      return idx >= 0 ? cells[idx].join(' ').trim() : '';
    };
    return {
      exam: cells[0] ? cells[0].join(' ').trim() : '',
      board: cellFor((c) => c.includes('board') || c.includes('university')),
      roll: cellFor((c) => c.includes('roll')),
      result: cellFor((c) => c.includes('result')),
      group: cellFor((c) => c.includes('group') || c.includes('subject')),
      year: cellFor((c) => c.includes('year')),
      duration: cellFor((c) => c.includes('duration')),
    };
  };

  const examRowMap: Array<[RegExp, string]> = [
    [/^s\.?\s*s\.?\s*c\.?$/i, 'ssc'],
    [/^h\.?\s*s\.?\s*c\.?$/i, 'hsc'],
    [/^honou?rs$/i, 'gra'],
    [/^(?:b\.?\s*sc\.?|b\.?\s*a\.?|b\.?\s*b\.?\s*a\.?|bachelor)/i, 'gra'],
    [/^m\.?\s*sc\.?$/i, 'mas'],
    [/^(?:m\.?\s*a\.?|m\.?\s*b\.?\s*a\.?|master)/i, 'mas'],
  ];

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    const firstWord = row.words[0] ? row.words[0].text : '';
    if (/other\s*qualif|declare|signature/i.test(row.words.map((w) => w.text).join(' '))) break;
    const match = examRowMap.find(([re]) => re.test(firstWord));
    if (!match) continue;
    const prefix = match[1];
    const cell = bucketRow(row);

    const resultMatch = cell.result.match(/(\d\.\d{1,2})/);
    const yearMatch = cell.year.match(/(\d{4})/);
    const cleanedGroup = cell.group
      .replace(/\b(?:of|out|in|on|cgpa|gpa)\b/gi, '')
      .replace(/[()0-9.]/g, '')
      .trim();
    const groupMatch = cleanedGroup.match(/([A-Za-z]{3,30})/);

    if (cell.board) out[`${prefix}Board`] = cell.board.replace(/\s*\/\s*/g, '/');
    if (cell.roll && /^\d{2,10}$/.test(cell.roll)) out[`${prefix}Roll`] = cell.roll;
    if (resultMatch) out[`${prefix}Result`] = resultMatch[1];
    if (groupMatch) out[`${prefix}Group`] = groupMatch[1];
    if (yearMatch) out[`${prefix}Year`] = yearMatch[1];
    if (cell.duration && /^\d{1,2}$/.test(cell.duration)) out[`${prefix}Duration`] = cell.duration;
    if (prefix === 'gra' || prefix === 'mas') {
      if (cell.board) out[`${prefix}Institute`] = cell.board;
      if (groupMatch) out[`${prefix}Subject`] = groupMatch[1];
    }
  }
  return out;
}

async function runOcrOnPdf(
  file: File,
  maxPages: number,
  options: CvImportOptions,
): Promise<{ text: string; tableFields: Record<string, string>; capped: boolean }> {
  const onProgress = options.onProgress;
  onProgress?.({ stage: 'ocr-loading', message: 'Loading the local OCR engine…' });
  await loadClassicScript(chrome.runtime.getURL(`${TESSERACT_PATH}tesseract.min.js`));
  const Tesseract = (window as unknown as { Tesseract?: any }).Tesseract;
  if (!Tesseract) {
    throw new CvImportError('ocr-unavailable', 'The local OCR engine could not be loaded.');
  }

  ensurePdfJs();
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPages: number = pdf.numPages || 0;
  const lastPage = Math.min(totalPages, maxPages);

  const worker = await Tesseract.createWorker('eng+ben', 1, {
    workerPath: chrome.runtime.getURL(`${TESSERACT_PATH}worker.min.js`),
    corePath: chrome.runtime.getURL(`${TESSERACT_PATH}tesseract-core-lstm.wasm.js`),
    langPath: chrome.runtime.getURL(`${TESSERACT_PATH}lang-data`),
    gzip: true,
    workerBlobURL: false,
    logger: (msg: { status?: string; progress?: number }) => {
      if (msg.status) {
        onProgress?.({
          stage: 'ocr-reading',
          message: msg.status + (msg.progress ? ` (${Math.round(msg.progress * 100)}%)` : ''),
        });
      }
    },
  });

  try {
    const pageTexts: string[] = [];
    let tableFields: Record<string, string> = {};
    const renderScale = 2;
    for (let pageNum = 1; pageNum <= lastPage; pageNum++) {
      onProgress?.({
        stage: 'ocr-rendering',
        message: `Rendering page ${pageNum} of ${lastPage}`,
        percent: Math.round(((pageNum - 1) / lastPage) * 100),
      });
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: renderScale });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new CvImportError('ocr-unavailable', 'Could not render the PDF page for OCR.');
      await page.render({ canvasContext: ctx, viewport }).promise;

      const { data } = await worker.recognize(canvas);
      const words: RawOcrWord[] = data.words?.length ? data.words : [];
      const rows = words.length ? groupWordsIntoRows(words) : [];
      pageTexts.push(rows.length ? rowsToLines(rows, canvas.width) : data.text || '');
      if (rows.length) {
        tableFields = {
          ...extractAddressTableFromRows(rows),
          ...extractEducationTableFromRows(rows),
          ...tableFields,
        };
      }
    }
    await pdf.destroy?.();
    return { text: pageTexts.join('\n'), tableFields, capped: totalPages > maxPages };
  } finally {
    await worker.terminate();
  }
}

/* ==========================================================================
 * Field extraction from text
 * ========================================================================== */

const SECTION_STOP =
  /^(?:education|educational|experience|work|employment|projects?|certifications?|awards?|languages?|references?|personal|summary|profile|objective|declaration|skills?)\b/i;

function getSectionLines(lines: string[], heading: RegExp): string[] {
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return [];
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (SECTION_STOP.test(lines[i]) && !heading.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out;
}

function extractSkills(lines: string[]): string[] {
  const inline = lines
    .map((line) => line.match(/^(?:technical\s+|key\s+|core\s+)?skills?\s*[:\-]\s*(.+)$/i)?.[1])
    .filter((v): v is string => !!v);
  const section = getSectionLines(lines, /^(?:technical\s+|key\s+|core\s+)?skills?(?:\s*&\s*[\w\s]+)?\s*:?\s*$/i);
  const raw = [...inline, ...section].join(', ');
  if (!raw.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;|•·/]+/)) {
    const skill = cleanValue(part, 40);
    if (skill.length < 2 || skill.length > 40) continue;
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(skill);
    if (out.length >= 24) break;
  }
  return out;
}

function extractSummary(lines: string[]): string {
  const section = getSectionLines(
    lines,
    /^(?:professional\s+summary|career\s+summary|summary|profile|career\s+objective|objective)\s*:?\s*$/i,
  );
  return section.join(' ').replace(/\s+/g, ' ').trim().slice(0, 800);
}

const MONTH_YEAR = '(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\s+)?(?:19|20)\\d{2}';
const DATE_RANGE = new RegExp(`(${MONTH_YEAR})\\s*(?:-|–|—|to)\\s*(${MONTH_YEAR}|present|current|now)`, 'i');

function extractExperience(lines: string[]): ExperienceRecord[] {
  const section = getSectionLines(lines, /^(?:work\s+experience|professional\s+experience|employment(?:\s+history)?|work\s+history|experience)\s*:?\s*$/i);
  if (!section.length) return [];

  const blocks: string[][] = [];
  let current: string[] = [];
  for (const line of section) {
    const isDateLine = DATE_RANGE.test(line);
    if (isDateLine && current.length > 0) {
      blocks.push(current);
      current = [];
    }
    current.push(line);
  }
  if (current.length) blocks.push(current);

  const records: ExperienceRecord[] = [];
  for (const block of blocks.slice(0, 6)) {
    const joined = block.join(' ');
    const range = joined.match(DATE_RANGE);
    if (!range && block.length < 2) continue;
    const header = block[0];
    let title = '';
    let company = '';
    const atMatch = header.match(/^(.{2,80}?)\s+(?:at|@)\s+(.{2,80})$/i);
    if (atMatch) {
      title = cleanValue(atMatch[1], 80);
      company = cleanValue(atMatch[2], 80);
    } else {
      const parts = header.split(/\s*[|–—]\s*|\s+-\s+|\s*,\s*/).map((p) => cleanValue(p, 80)).filter(Boolean);
      if (parts.length >= 2) {
        title = parts[0];
        company = parts[1];
      } else if (parts.length === 1) {
        title = parts[0];
      }
    }
    const responsibilities = block
      .slice(1)
      .map((line) => cleanValue(line.replace(/^[•·*\-]\s*/, ''), 500))
      .filter(Boolean)
      .join('\n')
      .slice(0, 1200);
    const record: ExperienceRecord = {
      title: title || undefined,
      company: company || undefined,
      from: range ? range[1] : undefined,
      to: range ? (/present|current|now/i.test(range[2]) ? 'Present' : range[2]) : undefined,
      responsibilities: responsibilities || undefined,
    };
    if (Object.values(record).some(Boolean)) records.push(record);
  }
  return records;
}

/**
 * Maps raw CV text onto reference-style field keys. Exported for unit tests.
 */
export function extractFieldsFromText(text: string): Record<string, string> {
  const flat = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const data: Record<string, string | null> = {};

  /* ---- name ---- */
  data.fullName =
    firstMatch(flat, [
      /(?:Applicant'?s?|Candidate'?s?)\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})(?:\n|$)/i,
      /(?:^|\n)\s*Full\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})(?:\n|$)/i,
      /(?:^|\n)\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})(?:\n|$)/i,
    ]) ||
    (lines[0] && /^[A-Za-z.\s'-]{3,60}$/.test(lines[0]) && !/resume|curriculum|vitae|profile/i.test(lines[0])
      ? lines[0]
      : null);

  const BN = '\\u0980-\\u09FF';
  data.nameBn = firstMatch(flat, [
    new RegExp(`(?:আবেদনকারীর|নাম)\\s*নাম\\s*[:\\-]?\\s*([${BN}\\s]{3,60})`, 'i'),
  ]);
  data.fatherName = firstMatch(flat, [/Father'?s?\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})/i]);
  data.motherName = firstMatch(flat, [/Mother'?s?\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})/i]);
  data.spouseName = firstMatch(flat, [
    /Spouse'?s?\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})/i,
    /(?:Husband|Wife)'?s?\s*Name\s*[:\-]\s*([A-Za-z.,'\t ]{3,60})/i,
  ]);

  /* ---- identity ---- */
  const dobRaw = firstMatch(flat, [
    /Date\s*of\s*Birth\s*[:\-]\s*([0-9A-Za-z,\/\-\s]{6,25})/i,
    /D\.?O\.?B\.?\s*[:\-]\s*([0-9A-Za-z,\/\-\s]{6,25})/i,
    /Birth\s*Date\s*[:\-]\s*([0-9A-Za-z,\/\-\s]{6,25})/i,
  ]);
  const dob = normalizeCvDate(dobRaw);
  if (dob) data.dateOfBirth = dob;

  const gender = firstMatch(flat, [/Gender\s*[:\-]\s*(Male|Female|Other)/i, /Sex\s*[:\-]\s*(Male|Female|Other)/i]);
  if (gender) data.gender = gender[0].toUpperCase() + gender.slice(1).toLowerCase();

  data.nationality = firstMatch(flat, [/Nationality\s*[:\-]\s*([A-Za-z \t]{4,30})/i]) || 'Bangladeshi';
  data.religion = firstMatch(flat, [/Religion\s*[:\-]\s*([A-Za-z \t]{3,20})/i]);
  const marital = firstMatch(flat, [/Marital\s*Status\s*[:\-]\s*(Married|Unmarried|Single|Divorced|Widowed)/i]);
  if (marital) {
    data.maritalStatus = /single|unmarried/i.test(marital) ? 'Single' : marital[0].toUpperCase() + marital.slice(1).toLowerCase();
  }
  data.bloodGroup = firstMatch(flat, [/Blood\s*Group\s*[:\-]\s*(A\+|A-|B\+|B-|AB\+|AB-|O\+|O-)/i]);
  data.fatherOccupation = firstMatch(flat, [/Father'?s?\s*Occupation\s*[:\-]\s*([A-Za-z \t]{3,40})/i]);

  data.nidNo = firstMatch(flat, [
    /N\.?I\.?D\.?\s*(?:No\.?|Number)?\s*[:\-]\s*([0-9]{10,17})/i,
    /National\s*ID\s*(?:No\.?)?\s*[:\-]\s*([0-9]{10,17})/i,
  ]);
  if (data.nidNo) data.nidType = 'NID';
  data.birthRegNo = firstMatch(flat, [/Birth\s*Reg(?:istration)?\.?\s*(?:No\.?)?\s*[:\-]\s*([0-9]{10,20})/i]);
  data.passportNo = firstMatch(flat, [/Passport\s*(?:No\.?|Number|ID)?\s*[:\-]\s*([A-Z0-9]{6,12})/i]);
  if (data.passportNo && /^n\W*a$/i.test(data.passportNo)) data.passportNo = null;

  /* ---- contact ---- */
  const mobile = firstMatch(flat, [
    /(?:Mobile|Phone|Cell|Contact)\s*(?:No\.?|Number)?\s*[:\-]\s*(?:\+?88)?(01[3-9]\d{8})/i,
    /(01[3-9]\d{8})/,
  ]) || firstMatch(flat, [/(\+?880\s?1[3-9]\d{8})/]);
  if (mobile) {
    const digitsOnly = mobile.replace(/\D/g, '').replace(/^880/, '0');
    data.mobile = digitsOnly;
    data.mobileConfirm = digitsOnly;
  }
  data.email = firstMatch(flat, [/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/]);

  /* ---- address ---- */
  data.presentAddress = firstMatch(flat, [/Present\s*Address\s*[:\-]\s*([^|\n]{5,120})/i]);
  data.permanentAddress = firstMatch(flat, [/Permanent\s*Address\s*[:\-]\s*([^|\n]{5,120})/i]);
  data.presentDistrict = firstMatch(flat, [/Present\s*(?:Address\s*)?District\s*[:\-]\s*([A-Za-z\s]{3,30})/i]);
  data.permanentDistrict = firstMatch(flat, [/Permanent\s*(?:Address\s*)?District\s*[:\-]\s*([A-Za-z\s]{3,30})/i]);
  data.presentUpazila = firstMatch(flat, [/Present\s*(?:Address\s*)?Upazila[^A-Za-z]*\s*[:\-]\s*([A-Za-z\s]{3,30})/i]);
  data.permanentUpazila = firstMatch(flat, [/Permanent\s*(?:Address\s*)?Upazila[^A-Za-z]*\s*[:\-]\s*([A-Za-z\s]{3,30})/i]);
  data.presentPostcode = firstMatch(flat, [/Present\s*(?:Address\s*)?Post\s*[- ]?Code\s*[:\-]\s*(\d{4})/i]);
  data.permanentPostcode = firstMatch(flat, [/Permanent\s*(?:Address\s*)?Post\s*[- ]?Code\s*[:\-]\s*(\d{4})/i]);
  // Fallback for CV-style address lines where sub-labels follow the address
  // (e.g. "Permanent Address: Village X, District: Khulna, Post Code: 9100").
  for (const prefix of ['present', 'permanent'] as const) {
    const segment = flat.match(new RegExp(`${prefix}\\s*(?:address)?[^|\\n]*`, 'i'))?.[0] || '';
    if (!segment) continue;
    data[`${prefix}District`] ||= firstMatch(segment, [/District\s*[:\-]\s*([A-Za-z\s]{3,30})/i]);
    data[`${prefix}Upazila`] ||= firstMatch(segment, [/Upazila[^A-Za-z]*[:\-]\s*([A-Za-z\s]{3,30})/i]);
    data[`${prefix}Post`] ||= firstMatch(segment, [/Post\s*Office\s*[:\-]\s*([A-Za-z\s]{3,30})/i]);
    data[`${prefix}Postcode`] ||= firstMatch(segment, [/Post\s*[- ]?Code\s*[:\-]\s*(\d{4})/i]);
  }

  /* ---- education ---- */
  for (const prefix of ['ssc', 'hsc'] as const) {
    const tag = prefix === 'ssc' ? /S\.?S\.?C\.?/i : /H\.?S\.?C\.?/i;
    data[`${prefix}Board`] = firstMatch(flat, [new RegExp(`${tag.source}[^\\n]*Board\\s*[:\\-]\\s*([A-Za-z \\t]{3,20})`, 'i')]);
    data[`${prefix}Year`] = firstMatch(flat, [
      new RegExp(`${tag.source}[^\\n]*(?:Year|Passing)\\s*[:\\-]\\s*(\\d{4})`, 'i'),
      new RegExp(`${tag.source}[^\\n]{0,80}(?<!\\d)((?:19|20)\\d{2})(?!\\d)`, 'i'),
    ]);
    data[`${prefix}Result`] = firstMatch(flat, [new RegExp(`${tag.source}[^\\n]*(?:GPA|Result|CGPA)\\s*[:\\-]\\s*(\\d\\.\\d{1,2})`, 'i')]);
    data[`${prefix}Roll`] = firstMatch(flat, [new RegExp(`${tag.source}[^\\n]*Roll\\s*(?:No\\.?)?\\s*[:\\-]\\s*(\\d{4,8})`, 'i')]);
    data[`${prefix}Group`] = firstMatch(flat, [new RegExp(`${tag.source}[^\\n]*Group\\s*[:\\-]\\s*(Science|Commerce|Arts|Humanities)`, 'i')]);
  }

  data.graInstitute = firstMatch(flat, [
    /(?:B\.?Sc\.?|B\.?A\.?|B\.?B\.?A\.?|Bachelor)[^\n]*(?:from|,)\s*([A-Za-z\s]{5,60}(?:University|College|Institute))/i,
    /Bachelor'?s?[^\n]*Institut(?:e|ion)\s*[:\-]\s*([A-Za-z\s]{5,60})/i,
  ]);
  data.graSubject = firstMatch(flat, [/(?:B\.?Sc\.?|Bachelor)[^\n]*in\s+([A-Za-z \t]{3,40})/i]);
  data.graYear = firstMatch(flat, [/(?:B\.?Sc\.?|Bachelor)[^\n]{0,60}(\d{4})/i]);
  data.graResult = firstMatch(flat, [/(?:B\.?Sc\.?|Bachelor)[^\n]*(?:CGPA|GPA)\s*[:\-]?\s*(\d\.\d{1,2})/i]);

  data.masInstitute = firstMatch(flat, [
    /(?:M\.?Sc\.?|M\.?A\.?|M\.?B\.?A\.?|Master'?s?)[^\n]*(?:from|,)\s*([A-Za-z\s]{5,60}(?:University|College|Institute))/i,
  ]);
  data.masSubject = firstMatch(flat, [/(?:M\.?Sc\.?|Master'?s?)[^\n]*in\s+([A-Za-z \t]{3,40})/i]);
  data.masYear = firstMatch(flat, [/(?:M\.?Sc\.?|Master'?s?)[^\n]{0,60}(\d{4})/i]);
  data.masResult = firstMatch(flat, [/(?:M\.?Sc\.?|Master'?s?)[^\n]*(?:CGPA|GPA)\s*[:\-]?\s*(\d\.\d{1,2})/i]);

  /* ---- misc flags ---- */
  data.experienceComputer = /computer\s*(?:literate|skills?|experience)/i.test(flat) ? 'Yes' : null;
  data.experienceSatlipi = /(typing\s*speed|satlipi|words?\s*per\s*minute|wpm)/i.test(flat) ? 'Yes' : null;

  const skills = extractSkills(lines);
  if (skills.length) data.skillsCsv = skills.join(', ');
  const summary = extractSummary(lines);
  if (summary) data.summary = summary;

  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== null && value !== undefined && value !== '') out[key] = value;
  }
  return out;
}

/* ==========================================================================
 * Mapping extracted fields onto the canonical profile schema
 * ========================================================================== */

function addressSegment(fields: Record<string, string>, prefix: 'present' | 'permanent'): AddressSegment {
  const seg: AddressSegment = {};
  const line = fields[`${prefix}Address`];
  if (line) seg.line1 = line;
  const district = fields[`${prefix}District`];
  if (district) seg.district = district;
  const upazila = fields[`${prefix}Upazila`];
  if (upazila) seg.upazila = upazila;
  const post = fields[`${prefix}Post`];
  if (post) seg.post = post;
  const postcode = fields[`${prefix}Postcode`];
  if (postcode) seg.postcode = postcode;
  const careOf = fields[`${prefix}CareOf`];
  if (careOf) seg.careOf = careOf;
  return seg;
}

function hasSegmentValues(seg: AddressSegment): boolean {
  return Object.values(seg).some((v) => !!v);
}

/** Builds the suggested profile plus the list of detected field keys. */
export function mapExtractedToProfile(
  fields: Record<string, string>,
  text: string,
): { data: Partial<ProfileData>; detectedFields: string[]; warnings: CvWarningCode[] } {
  const detected: string[] = [];
  const warnings: CvWarningCode[] = [];
  const mark = (key: string, present: boolean) => {
    if (present) detected.push(key);
  };

  const personal: NonNullable<ProfileData['personal']> = {};
  const identity: NonNullable<ProfileData['identity']> = {};
  const address: NonNullable<ProfileData['address']> = {};
  const education: EducationRecord[] = [];
  const experience: ExperienceRecord[] = [];
  const customFields: Record<string, string> = {};

  const assign = <T extends object>(target: T, key: keyof T, value: string | undefined) => {
    if (value) (target[key] as unknown) = value;
  };

  assign(personal, 'fullName', fields.fullName);
  mark('fullName', !!fields.fullName);
  assign(personal, 'nameBn', fields.nameBn);
  mark('nameBn', !!fields.nameBn);
  assign(personal, 'fatherName', fields.fatherName);
  mark('fatherName', !!fields.fatherName);
  assign(personal, 'motherName', fields.motherName);
  mark('motherName', !!fields.motherName);
  assign(personal, 'email', fields.email);
  mark('email', !!fields.email);
  assign(personal, 'phone', fields.mobile);
  mark('phone', !!fields.mobile);
  if (fields.mobile) personal.mobileConfirm = fields.mobile;
  assign(personal, 'fatherOccupation', fields.fatherOccupation);

  assign(identity, 'dateOfBirth', fields.dateOfBirth);
  mark('dateOfBirth', !!fields.dateOfBirth);
  assign(identity, 'gender', fields.gender);
  mark('gender', !!fields.gender);
  assign(identity, 'nationality', fields.nationality);
  assign(identity, 'religion', fields.religion);
  assign(identity, 'maritalStatus', fields.maritalStatus);
  assign(identity, 'spouseName', fields.spouseName);
  assign(identity, 'bloodGroup', fields.bloodGroup);
  assign(identity, 'nid', fields.nidNo);
  mark('nid', !!fields.nidNo);
  assign(identity, 'nidType', fields.nidType);
  assign(identity, 'birthRegNo', fields.birthRegNo);
  assign(identity, 'passportNo', fields.passportNo);

  const present = addressSegment(fields, 'present');
  const permanent = addressSegment(fields, 'permanent');
  if (hasSegmentValues(present)) {
    address.presentAddress = present;
    detected.push('presentAddress');
  }
  if (hasSegmentValues(permanent)) {
    address.permanentAddress = permanent;
    detected.push('permanentAddress');
  }

  const pushEducation = (
    level: 'SSC' | 'HSC' | 'Graduation' | 'Masters',
    prefix: 'ssc' | 'hsc' | 'gra' | 'mas',
    defaults: { exam?: string; title?: string },
  ) => {
    // Only create a record when the CV actually provided something for this
    // level; the display defaults (exam/title) alone must not count.
    const hasExtracted = [
      'Exam', 'Result', 'Year', 'Roll', 'Registration', 'Group',
      'Board', 'Institute', 'Subject', 'Duration',
    ].some((suffix) => !!fields[`${prefix}${suffix}`]);
    if (!hasExtracted) return;
    const record: EducationRecord = {
      level,
      exam: fields[`${prefix}Exam`] || defaults.exam,
      result: fields[`${prefix}Result`],
      year: fields[`${prefix}Year`],
      roll: fields[`${prefix}Roll`],
      registration: fields[`${prefix}Registration`],
      group: fields[`${prefix}Group`],
      board: fields[`${prefix}Board`],
      institute: fields[`${prefix}Institute`],
      organization: fields[`${prefix}Institute`],
      subject: fields[`${prefix}Subject`],
      duration: fields[`${prefix}Duration`],
      title: defaults.title,
    };
    education.push(record);
    detected.push(prefix === 'gra' ? 'graduation' : prefix === 'mas' ? 'masters' : prefix);
  };
  pushEducation('SSC', 'ssc', { exam: 'SSC' });
  pushEducation('HSC', 'hsc', { exam: 'HSC' });
  pushEducation('Graduation', 'gra', { title: 'Bachelor' });
  pushEducation('Masters', 'mas', { title: 'Masters' });
  if (!education.length && /education|academic/i.test(text)) warnings.push('no-education');

  const parsedExperience = extractExperience(text.split('\n').map((l) => l.trim()).filter(Boolean));
  experience.push(...parsedExperience);
  if (parsedExperience.length) detected.push('experience');
  else if (/experience|employment/i.test(text)) warnings.push('no-experience');

  const skills = (fields.skillsCsv || '').split(',').map((s) => cleanValue(s, 40)).filter(Boolean);
  if (skills.length) detected.push('skills');
  if (fields.summary) {
    customFields.professionalSummary = fields.summary;
    detected.push('summary');
  }
  if (fields.experienceComputer) customFields.experienceComputer = fields.experienceComputer;
  if (fields.experienceSatlipi) customFields.experienceSatlipi = fields.experienceSatlipi;

  const data: Partial<ProfileData> = {
    personal,
    identity,
    address,
    education,
    experience,
    skills,
    customFields,
  };
  return { data, detectedFields: [...new Set(detected)], warnings };
}

export function suggestedProfileLabel(data: Partial<ProfileData>, fileName: string): string {
  const name = data.personal?.fullName?.trim();
  if (name) return name.slice(0, 60);
  return fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'Imported CV';
}

/* ==========================================================================
 * Public entry point
 * ========================================================================== */

/**
 * Reads a PDF CV locally and returns profile-field suggestions for review.
 * Throws CvImportError with a stable code for every failure.
 */
export async function importCvPdf(file: File, options: CvImportOptions = {}): Promise<CvImportResult> {
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
  const ocrMaxPages = options.ocrMaxPages ?? DEFAULT_OCR_MAX_PAGES;
  const onProgress = options.onProgress;

  if (!file || file.size === 0) throw new CvImportError('empty-file', 'The selected file is empty.');
  if (file.size > maxFileBytes) {
    throw new CvImportError('file-too-large', `The selected file is larger than ${Math.round(maxFileBytes / (1024 * 1024))} MB.`);
  }
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    throw new CvImportError('invalid-type', 'Please select a PDF file.');
  }

  onProgress?.({ stage: 'reading', message: 'Reading the PDF locally…' });
  const textResult = await extractTextFromPdf(file, maxPages, onProgress);
  let text = textResult.text;
  let tableFields: Record<string, string> = {};
  let method: 'text' | 'ocr' = 'text';
  const warnings: CvWarningCode[] = [];
  if (textResult.capped) warnings.push('partial-text');
  let pageCount = textResult.pageCount;

  if (!text.trim()) {
    method = 'ocr';
    warnings.push('ocr-fallback');
    const ocrResult = await runOcrOnPdf(file, ocrMaxPages, options);
    text = ocrResult.text;
    tableFields = ocrResult.tableFields;
    if (ocrResult.capped) warnings.push('ocr-page-cap');
    pageCount = Math.min(pageCount, ocrMaxPages);
  }

  if (!text.trim()) {
    throw new CvImportError(
      'no-text',
      'No extractable text was found, even after local OCR. The scan quality may be too low to read.',
    );
  }

  onProgress?.({ stage: 'mapping', message: 'Matching the text to profile fields…' });
  const regexFields = extractFieldsFromText(text);
  const merged: Record<string, string> = { ...regexFields, ...tableFields };
  const { data, detectedFields, warnings: mappingWarnings } = mapExtractedToProfile(merged, text);
  warnings.push(...mappingWarnings);

  if (detectedFields.length === 0) {
    throw new CvImportError(
      'no-fields',
      'No recognizable profile fields were found in this CV. You can still create the profile manually.',
    );
  }

  return {
    fileName: file.name,
    suggestedLabel: suggestedProfileLabel(data, file.name),
    method,
    pageCount,
    data,
    detectedFields,
    warnings: [...new Set(warnings)],
  };
}
