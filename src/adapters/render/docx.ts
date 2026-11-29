import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, LevelFormat, Packer, Paragraph, TabStopType, TextRun,
} from 'docx';
import type { ResumeDoc } from '../../domain/resumeDoc';

const ACCENT = '1F4E79';
const FONT = 'Calibri';
const RIGHT_TAB = 9746; // A4 width 11906 minus 2 x 1080 twip margins

/** Splits [label](url) markdown links into hyperlinks and plain runs. */
function inline(text: string): (TextRun | ExternalHyperlink)[] {
  const out: (TextRun | ExternalHyperlink)[] = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(new TextRun(text.slice(last, m.index)));
    out.push(new ExternalHyperlink({ link: m[2], children: [new TextRun({ text: m[1], color: ACCENT, underline: {} })] }));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(new TextRun(text.slice(last)));
  return out;
}

const bullet = (t: string) => new Paragraph({ numbering: { reference: 'bullets', level: 0 }, spacing: { after: 20 }, children: [new TextRun(t)] });

export async function toDocx(d: ResumeDoc): Promise<Buffer> {
  // A missing name, headline or contact line is left out (no empty paragraphs).
  const kids: Paragraph[] = [
    ...(d.name.trim() ? [new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: d.name, bold: true, size: 46, color: ACCENT })] })] : []),
    ...(d.headline.trim() ? [new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: d.headline, size: 22 })] })] : []),
    ...(d.contactLine.trim() ? [new Paragraph({ spacing: { after: 120 }, children: inline(d.contactLine) })] : []),
  ];
  for (const s of d.sections) {
    kids.push(new Paragraph({
      spacing: { before: 200, after: 80 }, keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT, space: 1 } },
      children: [new TextRun({ text: s.heading.toUpperCase(), bold: true, color: ACCENT, size: 21, characterSpacing: 40 })],
    }));
    if (s.paragraph) kids.push(new Paragraph({ children: inline(s.paragraph) }));
    for (const i of s.list ?? []) kids.push(bullet(i));
    for (const e of s.entries ?? []) {
      kids.push(new Paragraph({
        spacing: { before: 100, after: 20 }, keepNext: true, tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
        children: [
          new TextRun({ text: e.org ? `${e.title} - ${e.org}` : e.title, bold: true }),
          ...(e.dateline ? [new TextRun({ text: `\t${e.dateline}` })] : []),
        ],
      }));
      for (const b of e.bullets) kids.push(bullet(b));
    }
  }
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    numbering: { config: [{ reference: 'bullets', levels: [{
      level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 360, hanging: 240 } } },
    }] }] },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 800, bottom: 800, left: 1080, right: 1080 } } }, children: kids }],
  });
  return Packer.toBuffer(doc);
}
