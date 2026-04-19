// Bitácora — client-side PDF export for the weekly report.
// No server. The PDF is built in the browser from the markdown-ish text
// the LLM returned, then handed to the iOS share sheet (Files, iCloud,
// Mail, AirDrop…) or falls back to a plain download.

// A4 in mm
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 22;
const MARGIN_TOP = 22;
const MARGIN_BOTTOM = 22;
const MAX_TEXT_WIDTH = PAGE_W - MARGIN_X * 2;

// Bitácora ink / soft (close approximations of the design tokens).
const INK = [26, 26, 26];
const SOFT = [90, 86, 80];
const MUTED = [154, 149, 141];
const LINE = [232, 228, 221];
const ACCENT = [45, 95, 63];

function setFill(doc, rgb) { doc.setFillColor(rgb[0], rgb[1], rgb[2]); }
function setText(doc, rgb) { doc.setTextColor(rgb[0], rgb[1], rgb[2]); }
function setDraw(doc, rgb) { doc.setDrawColor(rgb[0], rgb[1], rgb[2]); }

// Render one line at (x, y). Returns the y coordinate for the next line.
function writeWrapped(doc, text, x, y, opts = {}) {
  const { fontSize = 11, font = 'helvetica', style = 'normal',
          color = INK, lineHeight = 1.55, maxWidth = MAX_TEXT_WIDTH } = opts;
  doc.setFont(font, style);
  doc.setFontSize(fontSize);
  setText(doc, color);
  const lines = doc.splitTextToSize(text, maxWidth);
  const lh = fontSize * 0.3528 * lineHeight; // pt → mm
  for (const line of lines) {
    if (y + lh > PAGE_H - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
    doc.text(line, x, y);
    y += lh;
  }
  return y;
}

// Parse the informe markdown and render each block appropriately.
function renderMarkdown(doc, text, startY) {
  let y = startY;
  const lines = text.split('\n');
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');

    if (!line.trim()) {
      y += 3;
      continue;
    }

    if (line.startsWith('## ')) {
      y += 4;
      y = writeWrapped(doc, line.slice(3), MARGIN_X, y, {
        font: 'times', style: 'bold', fontSize: 15, color: INK, lineHeight: 1.2,
      });
      y += 2;
      continue;
    }
    if (line.startsWith('# ')) {
      y += 5;
      y = writeWrapped(doc, line.slice(2), MARGIN_X, y, {
        font: 'times', style: 'bold', fontSize: 18, color: INK, lineHeight: 1.2,
      });
      y += 3;
      continue;
    }
    if (/^\*[^*].*\*$/.test(line)) {
      // Italic single-line disclaimer
      y += 3;
      y = writeWrapped(doc, line.slice(1, -1), MARGIN_X, y, {
        style: 'italic', fontSize: 9.5, color: MUTED, lineHeight: 1.5,
      });
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('• ')) {
      const bulletY = y + 1.6;
      setFill(doc, SOFT);
      doc.circle(MARGIN_X + 1.2, bulletY, 0.7, 'F');
      y = writeWrapped(doc, line.slice(2), MARGIN_X + 5, y, {
        fontSize: 11, color: INK, maxWidth: MAX_TEXT_WIDTH - 5,
      });
      continue;
    }
    y = writeWrapped(doc, line, MARGIN_X, y, {
      fontSize: 11, color: INK, lineHeight: 1.6,
    });
  }
  return y;
}

function renderHeader(doc, meta) {
  let y = MARGIN_TOP;

  // Brand tag
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setText(doc, MUTED);
  doc.text('BITÁCORA · CUADERNO DE VOZ', MARGIN_X, y);

  // Title
  y += 8;
  doc.setFont('times', 'bold');
  doc.setFontSize(28);
  setText(doc, INK);
  doc.text('Informe', MARGIN_X, y);

  // Meta: date + psi
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  setText(doc, SOFT);
  const d = new Date();
  const dateStr = d.toLocaleDateString('es-AR', { year: 'numeric', month: 'long', day: 'numeric' });
  const metaParts = [dateStr];
  if (meta?.psi?.name) metaParts.push(`para ${meta.psi.name}`);
  if (meta?.patient) metaParts.push(`por ${meta.patient}`);
  doc.text(metaParts.join(' · '), MARGIN_X, y);

  // Separator
  y += 5;
  setDraw(doc, LINE);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);

  return y + 8;
}

function renderFooter(doc) {
  const pageCount = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, MUTED);
    const footer = `${p} / ${pageCount}  ·  bitácora.app  ·  generado con ayuda de IA, no constituye evaluación diagnóstica`;
    doc.text(footer, PAGE_W / 2, PAGE_H - 10, { align: 'center' });
  }
}

function buildReportPDF(markdown, meta) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const y0 = renderHeader(doc, meta);
  renderMarkdown(doc, markdown, y0);
  renderFooter(doc);
  return doc;
}

// Exports the report as a PDF. On iOS we prefer the share sheet; when that
// isn't available (or gets rejected outside a gesture) we open the PDF in a
// new tab so Safari's PDF preview takes over — the user can then hit the
// native share icon to send it to Files / iCloud / Mail / their psi.
//
// Returns { ok, via, url?, filename? } — when `via` is "open" the caller
// should expose the url to the user as a fallback link, because iOS can
// swallow the auto-triggered click in some PWA configurations.
async function exportReportAsPDF(markdown, meta) {
  const doc = buildReportPDF(markdown, meta);
  const filename = `bitacora-informe-${new Date().toISOString().slice(0, 10)}.pdf`;
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);

  if (navigator.canShare) {
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Bitácora — informe' });
        URL.revokeObjectURL(url);
        return { ok: true, via: 'share' };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          URL.revokeObjectURL(url);
          return { ok: false, via: 'cancelled' };
        }
        // Other share errors fall through to the open-in-tab fallback.
      }
    }
  }

  // Fallback: open the blob in a new tab. Desktop triggers download; iOS
  // Safari shows the PDF preview with a native share button.
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();

  // Keep the URL alive long enough for a follow-up tap if iOS swallowed
  // the auto-click. Caller can show the url as a visible link.
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
  return { ok: true, via: 'open', url, filename };
}

// Hand off the report text (no PDF) via the iOS share sheet — for the
// "enviar a mi psi" quick action.
async function shareReportText(markdown, meta) {
  const title = 'Bitácora — informe';
  const prefix = meta?.psi?.name ? `Para ${meta.psi.name}\n\n` : '';
  const body = prefix + markdown;
  if (navigator.share) {
    try {
      await navigator.share({ title, text: body });
      return { ok: true, via: 'share' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { ok: false, via: 'cancelled' };
    }
  }
  try { await navigator.clipboard.writeText(body); return { ok: true, via: 'clipboard' }; }
  catch { return { ok: false, via: 'unsupported' }; }
}

Object.assign(window, { exportReportAsPDF, shareReportText, buildReportPDF });
