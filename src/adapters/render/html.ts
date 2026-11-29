import type { ResumeDoc } from '../../domain/resumeDoc';

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Escapes text and turns [label](url) into anchors. */
export const linkify = (s: string): string =>
  esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');

const CSS = `@page{size:A4;margin:14mm 16mm}
body{font-family:Calibri,Carlito,Arial,sans-serif;font-size:10pt;line-height:1.3;color:#222;margin:0}
h1{font-size:23pt;color:#1F4E79;margin:0}
.headline{font-size:11pt;margin:2px 0}
.contact{color:#555;margin:2px 0 6px}
a{color:#1F4E79}
h2{font-size:10.5pt;color:#1F4E79;text-transform:uppercase;letter-spacing:.12em;border-bottom:1px solid #1F4E79;margin:12px 0 5px;padding-bottom:1px}
.entry{margin-top:6px;break-inside:avoid}
.head{display:flex;justify-content:space-between;font-weight:bold}
.date{font-weight:normal;white-space:nowrap}
ul{margin:2px 0 0;padding-left:18px}
p{margin:2px 0}`;

export function toHtml(d: ResumeDoc): string {
  const body = d.sections.map((s) => {
    const parts = [`<h2>${esc(s.heading)}</h2>`];
    if (s.paragraph) parts.push(`<p>${esc(s.paragraph)}</p>`);
    if (s.list?.length) parts.push(`<ul>${s.list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`);
    for (const e of s.entries ?? []) {
      parts.push(`<div class="entry"><div class="head"><span>${esc(e.org ? `${e.title} - ${e.org}` : e.title)}</span>` +
        (e.dateline ? `<span class="date">${esc(e.dateline)}</span>` : '') + '</div>' +
        (e.bullets.length ? `<ul>${e.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '') + '</div>');
    }
    return parts.join('');
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.name)}</title><style>${CSS}</style></head><body>` +
    (d.name.trim() ? `<h1>${esc(d.name)}</h1>` : '') + (d.headline.trim() ? `<div class="headline">${esc(d.headline)}</div>` : '') +
    (d.contactLine.trim() ? `<div class="contact">${linkify(d.contactLine)}</div>` : '') + `${body}</body></html>`;
}
