// Shared between the browser (live preview) and the server (the real e-mail), so both look the same.
// The look follows the Outlook mail the user showed: Calibri 11pt, Arabic body right-to-left with tight
// line spacing, and a left-aligned (LTR) signature block with the company logo.

export interface EmailSignature {
  greeting: string;   // e.g. "Best regards,"
  name: string;
  title: string;
  address: string;
  mobile: string;
  ext: string;
  email: string;
  website: string;
  extra: string;      // free extra lines under the details
  logo: string;       // data URL (png / jpeg / gif) or ""
  logoWidth: number;  // px
}

export const emptySignature = (): EmailSignature => ({
  greeting: '', name: '', title: '', address: '', mobile: '', ext: '', email: '', website: '', extra: '', logo: '', logoWidth: 150,
});

const FONT = "Calibri,'Segoe UI',Arial,sans-serif";
const BLUE = '#1F4E9C';
const LINK = '#0563C1';

const esc = (s: string) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "4th District" -> "4<sup>th</sup> District" (as in the sample signature) */
const withOrdinals = (s: string) => esc(s).replace(/(\d)(st|nd|rd|th)\b/g, '$1<sup>$2</sup>');

// ---------------------------------------------------------------------------
// Tables inside the body: consecutive lines that start and end with "|" are one table.
//   | البند | القيمة |
//   |---|---|            <- optional: marks the line above as the header row
//   | مقابل الانتفاع | 2,500 |
// ---------------------------------------------------------------------------
export const isTableLine = (line: string): boolean => /^\s*\|.*\|\s*$/.test(line);

export const parseTableRow = (line: string): string[] =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

const isSeparatorRow = (cells: string[]): boolean => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));

const CELL_BORDER = '1px solid #a6a6a6';

function tableToHtml(lines: string[]): string {
  const rows = lines.map(parseTableRow);
  let header: string[] | null = null;
  if (rows.length >= 2 && isSeparatorRow(rows[1])) {
    header = rows[0];
    rows.splice(0, 2);
  }
  const cell = (tag: 'th' | 'td', text: string) =>
    `<${tag} style="border:${CELL_BORDER};padding:4px 10px;font-family:${FONT};font-size:11pt;text-align:right;${tag === 'th' ? 'background:#f2f2f2;font-weight:bold;' : ''}">${text === '' ? '&nbsp;' : esc(text)}</${tag}>`;
  const head = header ? `<tr>${header.map((c) => cell('th', c)).join('')}</tr>` : '';
  const body = rows.filter((r) => !isSeparatorRow(r)).map((r) => `<tr>${r.map((c) => cell('td', c)).join('')}</tr>`).join('');
  return `<table dir="rtl" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0;direction:rtl;">${head}${body}</table>`;
}

/**
 * The body: one paragraph per line, no spacing between lines, an empty line stays an empty line
 * (exactly how Outlook keeps what was typed), right-to-left, Calibri 11pt. Table lines become a real table.
 */
export function bodyToHtml(body: string): string {
  const base = `margin:0;font-family:${FONT};font-size:11pt;`;
  const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (isTableLine(lines[i])) {
      const block: string[] = [];
      while (i < lines.length && isTableLine(lines[i])) { block.push(lines[i]); i++; }
      i--;
      out.push(tableToHtml(block));
      continue;
    }
    out.push(
      lines[i].trim() === ''
        ? `<p style="${base}">&nbsp;</p>`
        : `<p dir="rtl" style="${base}text-align:right;direction:rtl;">${esc(lines[i])}</p>`
    );
  }
  return out.join('');
}

/** Turn text copied from Excel / Word (tab separated) into table lines. First row becomes the header. */
export function tabsToTableMarkup(text: string): string | null {
  const rows = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  while (rows.length && rows[rows.length - 1].trim() === '') rows.pop();
  if (rows.length === 0 || !rows.some((r) => r.includes('\t'))) return null;
  const cells = rows.map((r) => r.split('\t').map((c) => c.trim().replace(/\|/g, '/')));
  const width = Math.max(...cells.map((c) => c.length));
  const fmt = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
  const out = [fmt(cells[0])];
  if (cells.length > 1) out.push(`|${Array.from({ length: width }, () => '---').join('|')}|`, ...cells.slice(1).map(fmt));
  return out.join('\n');
}

export function hasSignature(sig: EmailSignature | null | undefined): boolean {
  if (!sig) return false;
  return !!(sig.greeting || sig.name || sig.title || sig.address || sig.mobile || sig.ext || sig.email || sig.website || sig.extra || sig.logo);
}

/** Left-aligned signature: "Best regards," then a logo + details table. `logoSrc` is a data URL (preview) or cid:... (mail). */
export function signatureToHtml(sig: EmailSignature, logoSrc: string | null): string {
  const line = (inner: string) => `<div style="margin:0;font-family:${FONT};font-size:11pt;line-height:1.35;color:#000;">${inner}</div>`;
  const rows: string[] = [];
  if (sig.name) rows.push(`<div style="margin:0;font-family:${FONT};font-size:12pt;font-weight:bold;color:${BLUE};line-height:1.4;">${esc(sig.name)}</div>`);
  if (sig.title) rows.push(line(esc(sig.title)));
  if (sig.address) rows.push(line(withOrdinals(sig.address)));
  if (sig.mobile) rows.push(line(`<b>M&nbsp;&nbsp;&nbsp;:${esc(sig.mobile)}</b>`));
  if (sig.ext) rows.push(line(`<b>Ext : ${esc(sig.ext)}</b>`));
  if (sig.email) rows.push(line(`<a href="mailto:${esc(sig.email)}" style="color:${LINK};text-decoration:underline;">${esc(sig.email)}</a>`));
  if (sig.website) {
    const href = /^https?:\/\//i.test(sig.website) ? sig.website : `http://${sig.website}`;
    rows.push(line(`<a href="${esc(href)}" style="color:${LINK};text-decoration:underline;font-weight:bold;">${esc(sig.website)}</a>`));
  }
  if (sig.extra.trim()) sig.extra.split(/\r?\n/).forEach((l) => rows.push(line(l.trim() === '' ? '&nbsp;' : esc(l))));

  const greeting = sig.greeting
    ? `<p dir="ltr" style="margin:0 0 22px 0;font-family:${FONT};font-size:12pt;font-weight:bold;color:${BLUE};text-align:left;">${esc(sig.greeting)}</p>`
    : '';
  const logoCell = logoSrc
    ? `<td valign="top" style="padding:0 28px 0 8px;"><img src="${esc(logoSrc)}" width="${Math.max(40, Math.min(400, Number(sig.logoWidth) || 150))}" alt="" style="display:block;border:0;"></td>`
    : '';
  const details = rows.length
    ? `<td valign="top" style="padding:0;">${rows.join('')}</td>`
    : '';

  return `<div dir="ltr" style="text-align:left;direction:ltr;">${greeting}` +
    (logoCell || details ? `<table dir="ltr" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>${logoCell}${details}</tr></table>` : '') +
    `</div>`;
}

/** The whole message (body, one blank line, signature). */
export function buildEmailHtml(body: string, sig: EmailSignature | null, logoSrc: string | null): string {
  const parts = [bodyToHtml(body)];
  if (sig && hasSignature(sig)) {
    parts.push(`<p style="margin:0;font-family:${FONT};font-size:11pt;">&nbsp;</p>`);
    parts.push(signatureToHtml(sig, logoSrc));
  }
  return `<div style="font-family:${FONT};font-size:11pt;">${parts.join('')}</div>`;
}

export function signatureToText(sig: EmailSignature | null): string {
  if (!sig) return '';
  const l: string[] = [];
  if (sig.greeting) l.push(sig.greeting, '');
  if (sig.name) l.push(sig.name);
  if (sig.title) l.push(sig.title);
  if (sig.address) l.push(sig.address);
  if (sig.mobile) l.push(`M :${sig.mobile}`);
  if (sig.ext) l.push(`Ext : ${sig.ext}`);
  if (sig.email) l.push(sig.email);
  if (sig.website) l.push(sig.website);
  if (sig.extra.trim()) l.push(sig.extra.trim());
  return l.join('\n');
}
