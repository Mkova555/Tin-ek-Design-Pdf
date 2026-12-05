import { PDFDocument, PDFFont, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import {
  ConvertFileKind,
  FontPreset,
  MarginPreset,
  MergeEntryInput,
  PageOrientation,
  PageSizePreset,
  PdfCreationOptions,
  QueuedConvertFile,
  SignaturePlacement,
  WatermarkOptions
} from '../types/pdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export { pdfjsLib };

const fontBytesCache = new Map<string, Uint8Array>();

async function loadLocalFontBytes(fileName: string): Promise<Uint8Array | null> {
  const cached = fontBytesCache.get(fileName);
  if (cached) return cached;
  try {
    const res = await fetch(`./fonts/${fileName}`);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    fontBytesCache.set(fileName, buf);
    return buf;
  } catch {
    return null;
  }
}

async function embedFontPair(
  pdfDoc: PDFDocument,
  preset: FontPreset
): Promise<{ regular: PDFFont; bold: PDFFont }> {
  pdfDoc.registerFontkit(fontkit);
  const files: Record<FontPreset, [string, string]> = {
    sans: ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'],
    serif: ['DejaVuSerif.ttf', 'DejaVuSerif-Bold.ttf'],
    mono: ['DejaVuSansMono.ttf', 'DejaVuSansMono.ttf']
  };
  const [regFile, boldFile] = files[preset];
  const [regBytes, boldBytes] = await Promise.all([
    loadLocalFontBytes(regFile),
    loadLocalFontBytes(boldFile)
  ]);
  if (regBytes && boldBytes) {
    const regular = await pdfDoc.embedFont(regBytes, { subset: true });
    const bold = await pdfDoc.embedFont(boldBytes, { subset: true });
    return { regular, bold };
  }
  const stdReg =
    preset === 'serif'
      ? StandardFonts.TimesRoman
      : preset === 'mono'
        ? StandardFonts.Courier
        : StandardFonts.Helvetica;
  const stdBold =
    preset === 'serif'
      ? StandardFonts.TimesRomanBold
      : preset === 'mono'
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold;
  return {
    regular: await pdfDoc.embedFont(stdReg),
    bold: await pdfDoc.embedFont(stdBold)
  };
}

function resolvePageDimensions(size: PageSizePreset, orientation: PageOrientation): [number, number] {
  const base: Record<PageSizePreset, [number, number]> = {
    A4: [595.28, 841.89],
    Letter: [612, 792],
    A5: [419.53, 595.28]
  };
  const [w, h] = base[size];
  return orientation === 'landscape' ? [h, w] : [w, h];
}

function resolveMargin(preset: MarginPreset): number {
  switch (preset) {
    case 'narrow':
      return 34;
    case 'wide':
      return 70;
    default:
      return 52;
  }
}

function wrapTextToWidth(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const clean = text.replace(/\r/g, '');
  if (!clean.trim()) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        // Hard-break overly long tokens
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
            chunk = next;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

export function classifyFileKind(fileName: string, mimeType: string): ConvertFileKind | 'pdf' | 'unsupported' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf';
  if (
    mimeType.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)
  ) {
    return 'image';
  }
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.txt') || lower.endsWith('.log') || mimeType.startsWith('text/')) return 'text';
  return 'unsupported';
}

export async function createPdfFromMarkdown(options: PdfCreationOptions): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(options.title || 'Tinčekov-PDF dokument');
  pdfDoc.setCreator('Tinčekov-PDF');
  const { regular, bold } = await embedFontPair(pdfDoc, options.font);
  const [pageW, pageH] = resolvePageDimensions(options.pageSize, options.orientation);
  const margin = resolveMargin(options.margin);
  const topSpace = options.includeHeaderFooter ? margin + 16 : margin;
  const bottomSpace = options.includeHeaderFooter || options.includePageNumbers ? margin + 16 : margin;
  const contentWidth = pageW - margin * 2;

  const createdPages: PDFPage[] = [];
  let page = pdfDoc.addPage([pageW, pageH]);
  createdPages.push(page);
  let cursorY = pageH - topSpace;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < bottomSpace) {
      page = pdfDoc.addPage([pageW, pageH]);
      createdPages.push(page);
      cursorY = pageH - topSpace;
    }
  };

  if (options.title.trim()) {
    const titleSize = Math.max(16, options.fontSize + 7);
    const titleLines = wrapTextToWidth(options.title.trim(), bold, titleSize, contentWidth);
    for (const ln of titleLines) {
      ensureSpace(titleSize * 1.35);
      page.drawText(ln, {
        x: margin,
        y: cursorY,
        size: titleSize,
        font: bold,
        color: rgb(0.06, 0.09, 0.16)
      });
      cursorY -= titleSize * 1.35;
    }
    if (options.subtitle?.trim()) {
      const subSize = Math.max(10, options.fontSize);
      const subLines = wrapTextToWidth(options.subtitle.trim(), regular, subSize, contentWidth);
      for (const ln of subLines) {
        ensureSpace(subSize * 1.4);
        page.drawText(ln, {
          x: margin,
          y: cursorY,
          size: subSize,
          font: regular,
          color: rgb(0.39, 0.45, 0.55)
        });
        cursorY -= subSize * 1.4;
      }
    }
    cursorY -= 6;
    page.drawLine({
      start: { x: margin, y: cursorY },
      end: { x: pageW - margin, y: cursorY },
      thickness: 0.75,
      color: rgb(0.8, 0.84, 0.89)
    });
    cursorY -= 14;
  }

  const rawLines = options.body.replace(/\r/g, '').split('\n');
  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      cursorY -= options.fontSize * 0.75;
      i++;
      continue;
    }

    // Markdown table block
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableRows: string[][] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('|')) {
        const rowStr = rawLines[i].trim();
        const isSeparator = /^\|[\s\-:|]+\|$/.test(rowStr);
        if (!isSeparator) {
          const cells = rowStr
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim());
          tableRows.push(cells);
        }
        i++;
      }
      if (tableRows.length > 0) {
        const colCount = Math.max(...tableRows.map((r) => r.length), 1);
        const colW = contentWidth / colCount;
        const cellSize = Math.max(8.5, options.fontSize - 1);
        const rowH = cellSize * 2.0;

        for (let rIdx = 0; rIdx < tableRows.length; rIdx++) {
          ensureSpace(rowH + 4);
          const isHeader = rIdx === 0;
          if (isHeader) {
            page.drawRectangle({
              x: margin,
              y: cursorY - rowH + 6,
              width: contentWidth,
              height: rowH,
              color: rgb(0.95, 0.96, 0.98)
            });
          }
          page.drawRectangle({
            x: margin,
            y: cursorY - rowH + 6,
            width: contentWidth,
            height: rowH,
            borderColor: rgb(0.82, 0.85, 0.9),
            borderWidth: 0.5
          });
          for (let cIdx = 0; cIdx < colCount; cIdx++) {
            const cellText = tableRows[rIdx][cIdx] ?? '';
            const fontToUse = isHeader ? bold : regular;
            let fitted = cellText;
            while (fitted.length > 3 && fontToUse.widthOfTextAtSize(fitted, cellSize) > colW - 10) {
              fitted = `${fitted.slice(0, -4)}...`;
            }
            page.drawText(fitted, {
              x: margin + cIdx * colW + 5,
              y: cursorY - rowH + 12,
              size: cellSize,
              font: fontToUse,
              color: rgb(0.1, 0.14, 0.22)
            });
          }
          cursorY -= rowH;
        }
        cursorY -= 8;
      }
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      const sz = options.fontSize + 2;
      const wrapped = wrapTextToWidth(trimmed.slice(4), bold, sz, contentWidth);
      cursorY -= 4;
      for (const ln of wrapped) {
        ensureSpace(sz * 1.4);
        page.drawText(ln, { x: margin, y: cursorY, size: sz, font: bold, color: rgb(0.12, 0.16, 0.23) });
        cursorY -= sz * 1.4;
      }
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      const sz = options.fontSize + 4;
      const wrapped = wrapTextToWidth(trimmed.slice(3), bold, sz, contentWidth);
      cursorY -= 6;
      for (const ln of wrapped) {
        ensureSpace(sz * 1.45);
        page.drawText(ln, { x: margin, y: cursorY, size: sz, font: bold, color: rgb(0.73, 0.11, 0.11) });
        cursorY -= sz * 1.45;
      }
      i++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      const sz = options.fontSize + 6;
      const wrapped = wrapTextToWidth(trimmed.slice(2), bold, sz, contentWidth);
      cursorY -= 8;
      for (const ln of wrapped) {
        ensureSpace(sz * 1.45);
        page.drawText(ln, { x: margin, y: cursorY, size: sz, font: bold, color: rgb(0.06, 0.09, 0.16) });
        cursorY -= sz * 1.45;
      }
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteText = trimmed.slice(2);
      const wrapped = wrapTextToWidth(quoteText, regular, options.fontSize, contentWidth - 16);
      for (const ln of wrapped) {
        ensureSpace(options.fontSize * 1.5);
        page.drawLine({
          start: { x: margin + 4, y: cursorY + options.fontSize - 2 },
          end: { x: margin + 4, y: cursorY - 4 },
          thickness: 2,
          color: rgb(0.73, 0.11, 0.11)
        });
        page.drawText(ln, {
          x: margin + 14,
          y: cursorY,
          size: options.fontSize,
          font: regular,
          color: rgb(0.3, 0.35, 0.43)
        });
        cursorY -= options.fontSize * 1.5;
      }
      i++;
      continue;
    }

    // Bullet / numbered list
    if (/^[-*]\s+/.test(trimmed)) {
      const itemText = trimmed.replace(/^[-*]\s+/, '');
      const wrapped = wrapTextToWidth(itemText, regular, options.fontSize, contentWidth - 16);
      wrapped.forEach((ln, idx) => {
        ensureSpace(options.fontSize * 1.45);
        if (idx === 0) {
          page.drawText('•', {
            x: margin + 4,
            y: cursorY,
            size: options.fontSize,
            font: bold,
            color: rgb(0.73, 0.11, 0.11)
          });
        }
        page.drawText(ln, {
          x: margin + 16,
          y: cursorY,
          size: options.fontSize,
          font: regular,
          color: rgb(0.12, 0.16, 0.23)
        });
        cursorY -= options.fontSize * 1.45;
      });
      i++;
      continue;
    }

    // Regular paragraph (strip basic inline **bold** markers gracefully)
    const normalizedText = trimmed.replace(/\*\*(.*?)\*\*/g, '$1');
    const wrapped = wrapTextToWidth(normalizedText, regular, options.fontSize, contentWidth);
    for (const ln of wrapped) {
      ensureSpace(options.fontSize * 1.45);
      page.drawText(ln, {
        x: margin,
        y: cursorY,
        size: options.fontSize,
        font: regular,
        color: rgb(0.12, 0.16, 0.23)
      });
      cursorY -= options.fontSize * 1.45;
    }
    i++;
  }

  // Header & footer pass
  const total = createdPages.length;
  const dateStr = new Date().toLocaleDateString('hr-HR');
  createdPages.forEach((p, idx) => {
    if (options.includeHeaderFooter) {
      const hdr = options.title.trim() || 'Tinčekov-PDF';
      p.drawText(hdr.slice(0, 65), {
        x: margin,
        y: pageH - margin + 18,
        size: 8,
        font: regular,
        color: rgb(0.55, 0.6, 0.68)
      });
      p.drawText(dateStr, {
        x: pageW - margin - regular.widthOfTextAtSize(dateStr, 8),
        y: pageH - margin + 18,
        size: 8,
        font: regular,
        color: rgb(0.55, 0.6, 0.68)
      });
    }
    if (options.includePageNumbers) {
      const pgLabel = `Stranica ${idx + 1} od ${total}`;
      const labelW = regular.widthOfTextAtSize(pgLabel, 8.5);
      p.drawText(pgLabel, {
        x: (pageW - labelW) / 2,
        y: margin - 18,
        size: 8.5,
        font: regular,
        color: rgb(0.45, 0.5, 0.58)
      });
    }
  });

  return pdfDoc.save();
}

async function fileImageToPngBytes(file: File): Promise<{ pngBytes: Uint8Array; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Neuspjelo učitavanje slike ${file.name}.`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas kontekst nije dostupan.');
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(`Neuspjela obrada slike ${file.name}.`);
    return {
      pngBytes: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function stripHtmlTags(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body?.textContent ?? html.replace(/<[^>]+>/g, ' ');
}

export async function convertQueuedFilesToPdf(
  items: QueuedConvertFile[],
  options: {
    outputName: string;
    pageSize: PageSizePreset;
    orientation: PageOrientation;
    margin: MarginPreset;
    font: FontPreset;
    combineIntoSinglePdf: boolean;
    fitImageToPage: boolean;
  }
): Promise<Array<{ name: string; bytes: Uint8Array; pageCount: number }>> {
  const results: Array<{ name: string; bytes: Uint8Array; pageCount: number }> = [];

  if (options.combineIntoSinglePdf) {
    const pdfDoc = await PDFDocument.create();
    const { regular, bold } = await embedFontPair(pdfDoc, options.font);
    const [pageW, pageH] = resolvePageDimensions(options.pageSize, options.orientation);
    const margin = resolveMargin(options.margin);

    for (const item of items) {
      if (item.kind === 'image') {
        const { pngBytes, width, height } = await fileImageToPngBytes(item.file);
        const embedded = await pdfDoc.embedPng(pngBytes);
        const page = pdfDoc.addPage([pageW, pageH]);
        const availW = pageW - margin * 2;
        const availH = pageH - margin * 2;
        const scale = options.fitImageToPage
          ? Math.min(availW / width, availH / height)
          : Math.min(availW / width, availH / height, 1);
        const drawW = width * scale;
        const drawH = height * scale;
        page.drawImage(embedded, {
          x: (pageW - drawW) / 2,
          y: (pageH - drawH) / 2,
          width: drawW,
          height: drawH
        });
      } else {
        const text = await extractTextFromConvertFile(item);
        const subPdfBytes = await createPdfFromMarkdown({
          title: item.name.replace(/\.[^.]+$/, ''),
          fileName: item.name,
          body: text,
          pageSize: options.pageSize,
          orientation: options.orientation,
          margin: options.margin,
          font: options.font,
          fontSize: 11,
          includeHeaderFooter: true,
          includePageNumbers: false
        });
        const subDoc = await PDFDocument.load(subPdfBytes);
        const copied = await pdfDoc.copyPages(subDoc, subDoc.getPageIndices());
        copied.forEach((p) => pdfDoc.addPage(p));
        // Silence unused warnings if only images/subdocs
        void regular;
        void bold;
      }
    }

    const bytes = await pdfDoc.save();
    results.push({
      name: options.outputName,
      bytes,
      pageCount: pdfDoc.getPageCount()
    });
    return results;
  }

  for (const item of items) {
    const single = await convertQueuedFilesToPdf([item], {
      ...options,
      outputName: item.name.replace(/\.[^.]+$/, ''),
      combineIntoSinglePdf: true
    });
    results.push(...single);
  }
  return results;
}

async function extractTextFromConvertFile(item: QueuedConvertFile): Promise<string> {
  if (item.kind === 'docx') {
    const buf = await item.file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buf });
    return res.value || '(Prazan Word dokument)';
  }
  const raw = await item.file.text();
  if (item.kind === 'json') {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }
  if (item.kind === 'html') {
    return stripHtmlTags(raw);
  }
  if (item.kind === 'csv') {
    const lines = raw.replace(/\r/g, '').split('\n').filter((l) => l.trim().length > 0);
    if (lines.length === 0) return '';
    const delimiter = lines[0].includes(';') ? ';' : ',';
    const mdRows = lines.map((ln) => `| ${ln.split(delimiter).map((c) => c.trim().replace(/\|/g, '/')).join(' | ')} |`);
    if (mdRows.length >= 1) {
      const colCount = lines[0].split(delimiter).length;
      const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
      mdRows.splice(1, 0, sep);
    }
    return mdRows.join('\n');
  }
  return raw;
}

export function parsePageRange(
  input: string,
  totalPages: number
): { pages: number[]; error?: string } {
  const clean = input.trim();
  if (!clean) {
    return { pages: Array.from({ length: totalPages }, (_, i) => i) };
  }
  const result: number[] = [];
  const parts = clean.split(',').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-').map((s) => s.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > totalPages || a > b) {
        return { pages: [], error: `Neispravan raspon "${part}" (stranice 1–${totalPages}).` };
      }
      for (let p = a; p <= b; p++) result.push(p - 1);
    } else {
      const num = Number(part);
      if (!Number.isInteger(num) || num < 1 || num > totalPages) {
        return { pages: [], error: `Neispravna stranica "${part}" (1–${totalPages}).` };
      }
      result.push(num - 1);
    }
  }
  return { pages: result };
}

export async function mergeOrExtractPdfs(
  entries: MergeEntryInput[]
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const outDoc = await PDFDocument.create();
  for (const entry of entries) {
    const src = await PDFDocument.load(entry.bytes, { ignoreEncryption: true });
    const copied = await outDoc.copyPages(src, entry.pageIndices);
    copied.forEach((p) => outDoc.addPage(p));
  }
  const bytes = await outDoc.save();
  return { bytes, pageCount: outDoc.getPageCount() };
}

export async function applyWatermarkToPdf(
  pdfBytes: Uint8Array,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const { bold } = await embedFontPair(pdfDoc, 'sans');
  const pages = pdfDoc.getPages();

  const colorMap = {
    red: rgb(0.73, 0.11, 0.11),
    slate: rgb(0.28, 0.33, 0.41),
    amber: rgb(0.71, 0.33, 0.04)
  };
  const ink = colorMap[opts.color];
  const targetIndices = opts.applyToAllPages
    ? pages.map((_, i) => i)
    : [Math.min(Math.max(0, opts.pageIndex), pages.length - 1)];

  for (const idx of targetIndices) {
    const p = pages[idx];
    const { width, height } = p.getSize();
    const textW = bold.widthOfTextAtSize(opts.text, opts.fontSize);
    p.drawText(opts.text, {
      x: opts.diagonal ? width * 0.2 : Math.max(24, (width - textW) / 2),
      y: opts.diagonal ? height * 0.32 : height * 0.5,
      size: opts.fontSize,
      font: bold,
      color: ink,
      opacity: opts.opacity,
      rotate: opts.diagonal ? degrees(42) : degrees(0)
    });
  }
  return pdfDoc.save();
}

export async function applySignatureToPdf(
  pdfBytes: Uint8Array,
  placement: SignaturePlacement
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const page = pages[Math.min(Math.max(0, placement.pageIndex), pages.length - 1)];
  const { width, height } = page.getSize();

  const res = await fetch(placement.dataUrl);
  const imgBytes = new Uint8Array(await res.arrayBuffer());
  const isJpg = placement.dataUrl.startsWith('data:image/jpeg') || placement.dataUrl.startsWith('data:image/jpg');
  const embedded = isJpg ? await pdfDoc.embedJpg(imgBytes) : await pdfDoc.embedPng(imgBytes);

  const drawW = width * placement.widthRatio;
  const drawH = height * placement.heightRatio;
  const x = width * placement.xRatio;
  const y = height - height * placement.yRatio - drawH;

  page.drawImage(embedded, {
    x: Math.max(0, Math.min(width - drawW, x)),
    y: Math.max(0, Math.min(height - drawH, y)),
    width: drawW,
    height: drawH
  });
  return pdfDoc.save();
}

export async function createSearchableOcrPdf(
  pdfBytes: Uint8Array,
  pageTexts: Map<number, string>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const { regular } = await embedFontPair(pdfDoc, 'sans');
  const pages = pdfDoc.getPages();

  pageTexts.forEach((text, oneBasedPage) => {
    const page = pages[oneBasedPage - 1];
    if (!page || !text.trim()) return;
    const { width, height } = page.getSize();
    const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim().length > 0);
    const step = Math.max(10, (height - 40) / Math.max(lines.length, 1));
    lines.forEach((ln, idx) => {
      const y = Math.max(12, height - 24 - idx * step);
      page.drawText(ln.slice(0, 140), {
        x: 24,
        y,
        size: Math.min(10, Math.max(6, (width - 48) / Math.max(ln.length, 1))),
        font: regular,
        color: rgb(0, 0, 0),
        opacity: 0.01
      });
    });
  });

  return pdfDoc.save();
}

export async function generateStarterGuidePdf(): Promise<Uint8Array> {
  return createPdfFromMarkdown({
    title: 'Tinčekov-PDF — Brzi vodič za rad',
    subtitle: 'Osobni PDF preglednik, kreator i pretvarač za vaše računalo i mobitel',
    fileName: 'Tinčekov_PDF_Priručnik.pdf',
    pageSize: 'A4',
    orientation: 'portrait',
    margin: 'standard',
    font: 'sans',
    fontSize: 11,
    includeHeaderFooter: true,
    includePageNumbers: true,
    body: `## Dobrodošli u Tinčekov-PDF

Ova aplikacija radi potpuno lokalno u vašem pregledniku (IndexedDB), bez slanja dokumenata na vanjske poslužitelje. Nakon instalacije na laptop radi i bez internetske veze.

### Što sve možete raditi
- Preglednik: Otvaranje PDF datoteka, zumiranje, okretanje stranica, kopiranje teksta i ispis.
- Vodeni žig i potpis: Dodavanje teksta vodenog žiga te crtanje ili umetanje vlastitog potpisa izravno na stranicu.
- OCR prepoznavanje teksta: Pretvorba skeniranih stranica u pretraživi PDF sloj (podržan hrvatski jezik).
- Pretvarač u PDF: Brza pretvorba slika (PNG, JPG, WebP), Word (.docx), Markdown, TXT, CSV, JSON i HTML datoteka u PDF.
- PDF Kreator: Pisanje novih dokumenata s naslovima, listama, citatima i tablicama uz punu podršku za č, ć, ž, š i đ.
- Spajanje i izdvajanje: Spajanje više PDF datoteka ili izdvajanje odabranih stranica (npr. 1-3, 5).

> Savjet za desktop: Koristite Ctrl+O za brzo otvaranje datoteke, strelice lijevo/desno za listanje stranica te tipke + i - za zumiranje.`
  });
}
