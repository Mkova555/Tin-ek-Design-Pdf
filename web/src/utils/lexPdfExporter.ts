import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  CASE_OUTCOME_LABELS,
  CONTACT_CATEGORY_LABELS,
  DeadlineItem,
  DirectoryContact,
  PRIORITY_LABELS,
  PlannerTask,
  ResolvedCase
} from '../types/lexarhiv';
import { formatDateHr } from './formatters';

const fontCache = new Map<string, Uint8Array>();

async function loadFont(fileName: string): Promise<Uint8Array | null> {
  const cached = fontCache.get(fileName);
  if (cached) return cached;
  try {
    const res = await fetch(`./fonts/${fileName}`);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    fontCache.set(fileName, bytes);
    return bytes;
  } catch {
    return null;
  }
}

async function loadLexFonts(pdfDoc: PDFDocument): Promise<{
  sans: PDFFont;
  sansBold: PDFFont;
  serifBold: PDFFont;
}> {
  pdfDoc.registerFontkit(fontkit);
  const [sansBytes, boldBytes, playfairBytes] = await Promise.all([
    loadFont('DejaVuSans.ttf'),
    loadFont('DejaVuSans-Bold.ttf'),
    loadFont('playfair_display.ttf')
  ]);
  const fallbackSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fallbackBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const sans = sansBytes ? await pdfDoc.embedFont(sansBytes, { subset: true }) : fallbackSans;
  const sansBold = boldBytes ? await pdfDoc.embedFont(boldBytes, { subset: true }) : fallbackBold;
  const serifBold = playfairBytes
    ? await pdfDoc.embedFont(playfairBytes, { subset: true })
    : sansBold;
  return { sans, sansBold, serifBold };
}

function wrapParagraphs(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const leadingSpacesMatch = para.match(/^(\s+)/);
    const indent = leadingSpacesMatch ? leadingSpacesMatch[1] : '';
    const words = para.trim().split(/\s+/);
    let current = indent;
    for (const word of words) {
      const candidate = current.trim().length === 0 ? `${indent}${word}` : `${current} ${word}`;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current.trim().length > 0) out.push(current);
        if (font.widthOfTextAtSize(word, size) <= maxWidth) {
          current = `${indent}${word}`;
        } else {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth && chunk.length > 0) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current.trim().length > 0) out.push(current);
  }
  return out;
}

export async function generateTextPdf(options: {
  title: string;
  subtitle: string;
  metaLines: string[];
  bodyText: string;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(options.title || 'LexArhiv dokument');
  pdfDoc.setCreator('LexArhiv');

  const { sans, sansBold, serifBold } = await loadLexFonts(pdfDoc);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 48;
  const maxWidth = pageWidth - marginX * 2;

  const navy = rgb(15 / 255, 30 / 255, 54 / 255);
  const brass = rgb(184 / 255, 134 / 255, 43 / 255);
  const ink = rgb(24 / 255, 34 / 255, 48 / 255);
  const metaInk = rgb(75 / 255, 85 / 255, 99 / 255);
  const footerInk = rgb(120 / 255, 128 / 255, 140 / 255);

  const wrappedBody = wrapParagraphs(options.bodyText, sans, 11, maxWidth);
  let lineIdx = 0;
  let pageNum = 1;
  const generatedStr = formatDateHr(Date.now());

  while (lineIdx < wrappedBody.length || pageNum === 1) {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    let y = pageHeight - 56;

    if (pageNum === 1) {
      page.drawText(options.subtitle.toLocaleUpperCase('hr-HR'), {
        x: marginX,
        y,
        size: 10.5,
        font: sansBold,
        color: brass
      });
      y -= 24;

      const titleLines = wrapParagraphs(options.title, serifBold, 18, maxWidth);
      for (const tl of titleLines) {
        page.drawText(tl, {
          x: marginX,
          y,
          size: 18,
          font: serifBold,
          color: navy
        });
        y -= 24;
      }

      y -= 4;
      page.drawLine({
        start: { x: marginX, y },
        end: { x: pageWidth - marginX, y },
        thickness: 1.5,
        color: brass
      });
      y -= 18;

      for (const meta of options.metaLines) {
        const metaWrapped = wrapParagraphs(meta, sans, 10.5, maxWidth);
        for (const ml of metaWrapped) {
          page.drawText(ml, {
            x: marginX,
            y,
            size: 10.5,
            font: sans,
            color: metaInk
          });
          y -= 15;
        }
      }
      if (options.metaLines.length > 0) {
        y -= 10;
      }
    }

    while (lineIdx < wrappedBody.length && y > 64) {
      const line = wrappedBody[lineIdx];
      if (line.length > 0) {
        page.drawText(line, {
          x: marginX,
          y,
          size: 11,
          font: sans,
          color: ink
        });
      }
      y -= 16.5;
      lineIdx++;
    }

    page.drawText(`LexArhiv  |  Generirano: ${generatedStr}  |  Stranica ${pageNum}`, {
      x: marginX,
      y: 28,
      size: 9,
      font: sans,
      color: footerInk
    });

    pageNum++;
    if (lineIdx >= wrappedBody.length) break;
  }

  return pdfDoc.save();
}

export async function generateDeadlinesReportPdf(deadlines: DeadlineItem[]): Promise<Uint8Array> {
  const lines: string[] = [];
  if (deadlines.length === 0) {
    lines.push('Nema evidentiranih rokova.');
  } else {
    [...deadlines]
      .sort((a, b) => a.dueDateEpochMs - b.dueDateEpochMs)
      .forEach((d, idx) => {
        const status = d.completed ? '[ZAVRŠENO]' : '[AKTIVNO]';
        lines.push(`${idx + 1}. ${status} ${d.title}`);
        lines.push(
          `   Datum roka: ${formatDateHr(d.dueDateEpochMs)}  |  Prioritet: ${PRIORITY_LABELS[d.priority]}`
        );
        if (d.caseNumber || d.authority) {
          lines.push(
            `   Predmet: ${d.caseNumber || '-'}  |  Tijelo: ${d.authority || '-'}`
          );
        }
        if (d.notes) {
          lines.push(`   Bilješka: ${d.notes}`);
        }
        lines.push('');
      });
  }

  return generateTextPdf({
    title: 'Evidencija i praćenje rokova',
    subtitle: 'LexArhiv — Izvještaj rokova',
    metaLines: [`Ukupno stavki: ${deadlines.length}`],
    bodyText: lines.join('\n')
  });
}

export async function generatePlannerReportPdf(tasks: PlannerTask[]): Promise<Uint8Array> {
  const lines: string[] = [];
  if (tasks.length === 0) {
    lines.push('Nema zadataka u planeru.');
  } else {
    tasks.forEach((t, idx) => {
      const status = t.completed ? '[ZAVRŠENO]' : '[U TIJEKU]';
      lines.push(`${idx + 1}. ${status} ${t.title} (${t.rubrika})`);
      lines.push(
        `   Rok: ${formatDateHr(t.dueDateEpochMs)}  |  Prioritet: ${PRIORITY_LABELS[t.priority]}`
      );
      if (t.description) lines.push(`   Opis: ${t.description}`);
      if (t.checks.length > 0) {
        lines.push('   Provjeravanja:');
        t.checks.forEach((c) => {
          lines.push(`     ${c.done ? '[x]' : '[ ]'} ${c.text}`);
        });
      }
      lines.push('');
    });
  }

  return generateTextPdf({
    title: 'Planer zadataka i provjeravanja',
    subtitle: 'LexArhiv — Operativni planer',
    metaLines: [`Ukupno zadataka: ${tasks.length}`],
    bodyText: lines.join('\n')
  });
}

export async function generateContactsReportPdf(contacts: DirectoryContact[]): Promise<Uint8Array> {
  const lines: string[] = [];
  if (contacts.length === 0) {
    lines.push('Adresar je prazan.');
  } else {
    [...contacts]
      .sort((a, b) => a.name.localeCompare(b.name, 'hr'))
      .forEach((c, idx) => {
        lines.push(`${idx + 1}. ${c.name} [${CONTACT_CATEGORY_LABELS[c.category]}]`);
        if (c.address) lines.push(`   Adresa: ${c.address}`);
        if (c.phone) lines.push(`   Telefon: ${c.phone}`);
        if (c.email) lines.push(`   E-pošta: ${c.email}`);
        if (c.referenceNumber) lines.push(`   OIB / Broj: ${c.referenceNumber}`);
        if (c.notes) lines.push(`   Napomena: ${c.notes}`);
        lines.push('');
      });
  }

  return generateTextPdf({
    title: 'Adresar i brojevi',
    subtitle: 'LexArhiv — Imenik stranaka i institucija',
    metaLines: [`Ukupno kontakata: ${contacts.length}`],
    bodyText: lines.join('\n')
  });
}

export async function generateResolvedCasePdf(caseItem: ResolvedCase): Promise<Uint8Array> {
  return generateTextPdf({
    title: caseItem.title,
    subtitle: 'Baza uspješno riješenih sporova i tužbi',
    metaLines: [
      `Broj predmeta: ${caseItem.caseNumber || '-'}`,
      `Vrsta spora: ${caseItem.disputeType}  |  Rubrika: ${caseItem.rubrika}`,
      `Sud / Tijelo: ${caseItem.court || '-'}`,
      `Protustranka: ${caseItem.opposingParty || '-'}`,
      `Ishod: ${CASE_OUTCOME_LABELS[caseItem.outcome]}  |  Iznos/Vrijednost: ${caseItem.awardedAmount || '-'}`,
      `Datum rješenja: ${formatDateHr(caseItem.resolvedDateEpochMs)}`
    ],
    bodyText: caseItem.legalSummary || 'Nema dodatnog pravnog obrazloženja.'
  });
}
