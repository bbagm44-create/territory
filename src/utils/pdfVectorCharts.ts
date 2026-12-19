import jsPDF from 'jspdf';
import { formatNumber, formatPercent } from './formatters';

export const PDF_COLORS = {
  red: [230, 0, 0] as [number, number, number],
  redDark: [184, 0, 0] as [number, number, number],
  redSoft: [254, 242, 242] as [number, number, number],
  graphite: [32, 33, 36] as [number, number, number],
  charcoal: [55, 65, 81] as [number, number, number],
  gray: [107, 114, 128] as [number, number, number],
  border: [229, 231, 235] as [number, number, number],
  bg: [245, 246, 248] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  amber: [202, 138, 4] as [number, number, number],
  amberDark: [161, 98, 7] as [number, number, number],
  teal: [15, 118, 110] as [number, number, number],
  blue: [37, 99, 235] as [number, number, number],
  slate: [100, 116, 139] as [number, number, number],
  violet: [109, 40, 217] as [number, number, number],
  emerald: [5, 150, 105] as [number, number, number],
};

export const PDF_PALETTE: Array<[number, number, number]> = [
  PDF_COLORS.red,
  PDF_COLORS.graphite,
  PDF_COLORS.teal,
  PDF_COLORS.blue,
  PDF_COLORS.amber,
  PDF_COLORS.violet,
  PDF_COLORS.slate,
  PDF_COLORS.emerald,
  [180, 83, 9],
  [190, 24, 93],
];

export interface PdfBarDatum {
  label: string;
  value: number;
  pct?: number;
  color?: [number, number, number];
}

export interface PdfGroupedBarDatum {
  label: string;
  series: number[];
}

export interface PdfComboDatum {
  label: string;
  barA: number;
  barB: number;
  linePct: number | null;
}

export interface PdfLineSeries {
  name: string;
  color: [number, number, number];
  values: number[];
}

function truncateLabel(text: string, maxLen: number): string {
  const clean = String(text ?? '').trim() || '—';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function drawCardShell(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  subtitle?: string
): { innerTop: number } {
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setFillColor(...PDF_COLORS.white);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, h, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(truncateLabel(title, 64), x + 4, y + 5.5);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(truncateLabel(subtitle, 90), x + 4, y + 9);
    return { innerTop: y + 12.5 };
  }
  return { innerTop: y + 9.5 };
}

function drawEmptyNotice(doc: jsPDF, x: number, y: number, w: number, h: number, msg: string) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(msg, x + w / 2, y + h / 2, { align: 'center' });
}

/** Vertical Bar Chart with crisp vector labels and optional % share */
export function drawPdfVerticalBarChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    data: PdfBarDatum[];
    defaultColor?: [number, number, number];
    showPct?: boolean;
    maxItems?: number;
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  const items = opts.data.slice(0, opts.maxItems ?? 12);
  if (items.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem dados disponíveis para os filtros selecionados.');
    return;
  }

  const left = opts.x + 8;
  const right = opts.x + opts.w - 5;
  const top = innerTop + 4;
  const bottom = opts.y + opts.h - 13;
  const chartW = right - left;
  const chartH = Math.max(10, bottom - top);
  const maxVal = Math.max(1, ...items.map((d) => d.value));

  // Subtle horizontal gridlines
  doc.setDrawColor(240, 241, 244);
  doc.setLineWidth(0.2);
  for (let i = 0; i <= 3; i++) {
    const gy = bottom - (chartH * i) / 3;
    doc.line(left, gy, right, gy);
    if (i > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.setTextColor(...PDF_COLORS.gray);
      doc.text(formatNumber(Math.round((maxVal * i) / 3)), left - 1.2, gy + 1.2, { align: 'right' });
    }
  }

  const slotW = chartW / items.length;
  const barW = Math.min(11, slotW * 0.62);

  items.forEach((d, idx) => {
    const cx = left + slotW * idx + slotW / 2;
    const bh = Math.max(0.5, (d.value / maxVal) * chartH);
    const col = d.color ?? opts.defaultColor ?? PDF_COLORS.red;

    doc.setFillColor(...col);
    doc.rect(cx - barW / 2, bottom - bh, barW, bh, 'F');

    // Value label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.2);
    doc.setTextColor(...PDF_COLORS.graphite);
    const valStr = opts.showPct && d.pct !== undefined
      ? `${formatNumber(d.value)} (${d.pct.toFixed(1)}%)`
      : formatNumber(d.value);
    doc.text(valStr, cx, bottom - bh - 1.2, { align: 'center' });

    // X label
    const maxChars = items.length > 9 ? 10 : items.length > 6 ? 13 : 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(truncateLabel(d.label, maxChars), cx, bottom + 3.8, { align: 'center' });
  });

  // Baseline
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(left, bottom, right, bottom);
}

/** Horizontal Bar Chart — ideal for executives, cities, portfolios, condos */
export function drawPdfHorizontalBarChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    data: PdfBarDatum[];
    defaultColor?: [number, number, number];
    showPct?: boolean;
    maxItems?: number;
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  const items = opts.data.slice(0, opts.maxItems ?? 10);
  if (items.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem dados disponíveis para os filtros selecionados.');
    return;
  }

  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  const labelW = Math.min(48, opts.w * 0.34);
  const valueAreaW = opts.showPct ? 24 : 15;
  const barLeft = opts.x + 4 + labelW + 2;
  const barMaxW = Math.max(20, opts.w - 8 - labelW - valueAreaW - 2);
  const top = innerTop + 1;
  const availH = opts.y + opts.h - 4 - top;
  const rowH = availH / items.length;
  const barH = Math.min(4.8, rowH * 0.62);
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  items.forEach((d, idx) => {
    const ry = top + idx * rowH;
    const cy = ry + rowH / 2;
    const bw = Math.max(0.8, (d.value / maxVal) * barMaxW);

    // Label
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(truncateLabel(d.label, Math.floor(labelW / 1.65)), opts.x + 4, cy + 1.5);

    // Track
    doc.setFillColor(...PDF_COLORS.bg);
    doc.rect(barLeft, cy - barH / 2, barMaxW, barH, 'F');

    // Fill
    const col = d.color ?? opts.defaultColor ?? PDF_COLORS.red;
    doc.setFillColor(...col);
    doc.rect(barLeft, cy - barH / 2, bw, barH, 'F');

    // Value + optional %
    const pct = d.pct !== undefined ? d.pct : (d.value / total) * 100;
    const text = opts.showPct ? `${formatNumber(d.value)} (${pct.toFixed(1)}%)` : formatNumber(d.value);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.6);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(text, barLeft + barMaxW + 2, cy + 1.5);
  });
}

/** Grouped Column Chart (2-3 series) with legend & labels */
export function drawPdfGroupedBarChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    seriesNames: string[];
    seriesColors: Array<[number, number, number]>;
    data: PdfGroupedBarDatum[];
    maxItems?: number;
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  const items = opts.data.slice(0, opts.maxItems ?? 10);
  if (items.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem dados disponíveis para comparação.');
    return;
  }

  const left = opts.x + 9;
  const right = opts.x + opts.w - 5;
  const top = innerTop + 4;
  const bottom = opts.y + opts.h - 14;
  const chartW = right - left;
  const chartH = Math.max(10, bottom - top);
  const maxVal = Math.max(1, ...items.flatMap((d) => d.series));

  doc.setDrawColor(240, 241, 244);
  doc.setLineWidth(0.2);
  for (let i = 0; i <= 3; i++) {
    const gy = bottom - (chartH * i) / 3;
    doc.line(left, gy, right, gy);
    if (i > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.setTextColor(...PDF_COLORS.gray);
      doc.text(formatNumber(Math.round((maxVal * i) / 3)), left - 1.2, gy + 1.2, { align: 'right' });
    }
  }

  const numSeries = opts.seriesNames.length;
  const slotW = chartW / items.length;
  const innerGap = 0.7;
  const barW = Math.min(7, (slotW * 0.72 - innerGap * (numSeries - 1)) / numSeries);

  items.forEach((d, idx) => {
    const groupW = numSeries * barW + (numSeries - 1) * innerGap;
    const gx = left + slotW * idx + (slotW - groupW) / 2;

    d.series.forEach((val, sIdx) => {
      const bx = gx + sIdx * (barW + innerGap);
      const bh = Math.max(0.4, (val / maxVal) * chartH);
      doc.setFillColor(...(opts.seriesColors[sIdx] ?? PDF_PALETTE[sIdx % PDF_PALETTE.length]));
      doc.rect(bx, bottom - bh, barW, bh, 'F');

      if (items.length <= 10) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(4.6);
        doc.setTextColor(...PDF_COLORS.graphite);
        doc.text(formatNumber(val), bx + barW / 2, bottom - bh - 0.9, { align: 'center' });
      }
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.1);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(
      truncateLabel(d.label, items.length > 8 ? 10 : 14),
      left + slotW * idx + slotW / 2,
      bottom + 3.8,
      { align: 'center' }
    );
  });

  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(left, bottom, right, bottom);

  // Legend
  let lx = opts.x + 4;
  const ly = opts.y + opts.h - 4.2;
  opts.seriesNames.forEach((name, idx) => {
    doc.setFillColor(...(opts.seriesColors[idx] ?? PDF_PALETTE[idx % PDF_PALETTE.length]));
    doc.rect(lx, ly - 2.2, 2.8, 2.2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.6);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(name, lx + 3.8, ly - 0.2);
    lx += doc.getTextWidth(name) + 9;
  });
}

/** Combo Bar + Percentage Line Chart (Commercial Performance style) */
export function drawPdfComboChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    barALabel: string;
    barBLabel: string;
    lineLabel: string;
    data: PdfComboDatum[];
    maxItems?: number;
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  const items = opts.data.slice(0, opts.maxItems ?? 10);
  if (items.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem dados para os filtros selecionados.');
    return;
  }

  const left = opts.x + 9;
  const right = opts.x + opts.w - 9;
  const top = innerTop + 4;
  const bottom = opts.y + opts.h - 14;
  const chartW = right - left;
  const chartH = Math.max(10, bottom - top);

  const maxBar = Math.max(1, ...items.map((d) => Math.max(d.barA, d.barB)));
  const maxPct = Math.max(10, ...items.map((d) => d.linePct ?? 0));

  doc.setDrawColor(240, 241, 244);
  doc.setLineWidth(0.2);
  for (let i = 0; i <= 3; i++) {
    const gy = bottom - (chartH * i) / 3;
    doc.line(left, gy, right, gy);
  }

  const slotW = chartW / items.length;
  const barW = Math.min(6.8, slotW * 0.31);
  const pts: Array<{ px: number; py: number; pct: number }> = [];

  items.forEach((d, idx) => {
    const cx = left + slotW * idx + slotW / 2;

    const hA = (d.barA / maxBar) * chartH;
    doc.setFillColor(...PDF_COLORS.graphite);
    doc.rect(cx - barW - 0.4, bottom - hA, barW, hA, 'F');

    const hB = (d.barB / maxBar) * chartH;
    doc.setFillColor(...PDF_COLORS.red);
    doc.rect(cx + 0.4, bottom - hB, barW, hB, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.6);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(formatNumber(d.barA), cx - barW / 2 - 0.4, bottom - hA - 0.9, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(truncateLabel(d.label, 12), cx, bottom + 3.8, { align: 'center' });

    if (d.linePct !== null) {
      const py = bottom - (Math.min(d.linePct, maxPct) / maxPct) * chartH;
      pts.push({ px: cx, py, pct: d.linePct });
    }
  });

  if (pts.length > 0) {
    doc.setDrawColor(...PDF_COLORS.amber);
    doc.setLineWidth(0.75);
    for (let i = 0; i < pts.length - 1; i++) {
      doc.line(pts[i].px, pts[i].py, pts[i + 1].px, pts[i + 1].py);
    }
    pts.forEach((pt) => {
      doc.setFillColor(...PDF_COLORS.amber);
      doc.circle(pt.px, pt.py, 1.05, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.9);
      doc.setTextColor(...PDF_COLORS.amberDark);
      doc.text(`${pt.pct.toFixed(1)}%`, pt.px, pt.py - 2.1, { align: 'center' });
    });
  }

  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(left, bottom, right, bottom);

  // Legend
  let lx = opts.x + 4;
  const ly = opts.y + opts.h - 4.2;
  doc.setFillColor(...PDF_COLORS.graphite);
  doc.rect(lx, ly - 2.2, 2.8, 2.2, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(...PDF_COLORS.charcoal);
  doc.text(opts.barALabel, lx + 3.8, ly - 0.2);
  lx += doc.getTextWidth(opts.barALabel) + 9;

  doc.setFillColor(...PDF_COLORS.red);
  doc.rect(lx, ly - 2.2, 2.8, 2.2, 'F');
  doc.text(opts.barBLabel, lx + 3.8, ly - 0.2);
  lx += doc.getTextWidth(opts.barBLabel) + 9;

  doc.setDrawColor(...PDF_COLORS.amber);
  doc.setLineWidth(0.75);
  doc.line(lx, ly - 1.1, lx + 4.5, ly - 1.1);
  doc.text(opts.lineLabel, lx + 5.8, ly - 0.2);
}

/** High-resolution Vector Donut Chart with Legend & Absolute/% breakdown */
export function drawPdfDonutChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    centerLabel?: string;
    data: PdfBarDatum[];
    maxSlices?: number;
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  const nonZero = opts.data.filter((d) => d.value > 0);
  if (nonZero.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem registros para composição.');
    return;
  }

  const maxSlices = opts.maxSlices ?? 6;
  const sorted = [...nonZero].sort((a, b) => b.value - a.value);
  const slices: PdfBarDatum[] =
    sorted.length <= maxSlices
      ? sorted
      : [
          ...sorted.slice(0, maxSlices - 1),
          {
            label: 'Outros',
            value: sorted.slice(maxSlices - 1).reduce((s, i) => s + i.value, 0),
            color: PDF_COLORS.slate,
          },
        ];

  const total = slices.reduce((s, i) => s + i.value, 0) || 1;
  const availH = opts.y + opts.h - innerTop - 4;
  const radius = Math.min(availH * 0.44, opts.w * 0.22, 20);
  const innerR = radius * 0.56;
  const cx = opts.x + 8 + radius;
  const cy = innerTop + availH / 2;

  let startAngle = -Math.PI / 2;
  slices.forEach((slice, idx) => {
    const angle = (slice.value / total) * Math.PI * 2;
    const endAngle = startAngle + angle;
    const color = slice.color ?? PDF_PALETTE[idx % PDF_PALETTE.length];
    const steps = Math.max(8, Math.ceil((angle / (Math.PI * 2)) * 72));

    // Build filled polygon ring segment
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const a = startAngle + (angle * s) / steps;
      pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
    }
    for (let s = steps; s >= 0; s--) {
      const a = startAngle + (angle * s) / steps;
      pts.push([cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR]);
    }

    doc.setFillColor(...color);
    doc.setDrawColor(...PDF_COLORS.white);
    doc.setLineWidth(0.3);
    const lines: Array<[number, number]> = [];
    for (let i = 1; i < pts.length; i++) {
      lines.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
    }
    doc.lines(lines, pts[0][0], pts[0][1], [1, 1], 'FD', true);
    startAngle = endAngle;
  });

  // Center KPI
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(formatNumber(total), cx, cy + 0.5, { align: 'center' });
  if (opts.centerLabel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.8);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(opts.centerLabel, cx, cy + 3.6, { align: 'center' });
  }

  // Right Legend with exact counts & %
  const legX = cx + radius + 7;
  const legMaxW = opts.x + opts.w - legX - 4;
  const rowStep = Math.min(6.4, availH / slices.length);
  const legStartY = cy - (slices.length * rowStep) / 2 + rowStep * 0.55;

  slices.forEach((slice, idx) => {
    const ry = legStartY + idx * rowStep;
    const color = slice.color ?? PDF_PALETTE[idx % PDF_PALETTE.length];
    const pct = (slice.value / total) * 100;

    doc.setFillColor(...color);
    doc.rect(legX, ry - 2, 2.5, 2.2, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.6);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(truncateLabel(slice.label, Math.max(10, Math.floor(legMaxW / 2.2))), legX + 3.5, ry - 0.1);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(`${formatNumber(slice.value)} (${formatPercent(pct)})`, opts.x + opts.w - 4, ry - 0.1, {
      align: 'right',
    });
  });
}

/** Multi-series Line / Evolution Chart */
export function drawPdfLineChart(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    labels: string[];
    series: PdfLineSeries[];
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  if (opts.labels.length === 0 || opts.series.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem série temporal disponível.');
    return;
  }

  const left = opts.x + 9;
  const right = opts.x + opts.w - 6;
  const top = innerTop + 3;
  const bottom = opts.y + opts.h - 14;
  const chartW = right - left;
  const chartH = Math.max(10, bottom - top);
  const maxVal = Math.max(1, ...opts.series.flatMap((s) => s.values));

  doc.setDrawColor(240, 241, 244);
  doc.setLineWidth(0.2);
  for (let i = 0; i <= 3; i++) {
    const gy = bottom - (chartH * i) / 3;
    doc.line(left, gy, right, gy);
    if (i > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.setTextColor(...PDF_COLORS.gray);
      doc.text(formatNumber(Math.round((maxVal * i) / 3)), left - 1.2, gy + 1.2, { align: 'right' });
    }
  }

  const count = opts.labels.length;
  const stepX = count > 1 ? chartW / (count - 1) : 0;

  opts.series.forEach((serie) => {
    doc.setDrawColor(...serie.color);
    doc.setLineWidth(0.65);
    const pts = serie.values.map((v, i) => ({
      px: count > 1 ? left + i * stepX : left + chartW / 2,
      py: bottom - (v / maxVal) * chartH,
    }));
    for (let i = 0; i < pts.length - 1; i++) {
      doc.line(pts[i].px, pts[i].py, pts[i + 1].px, pts[i + 1].py);
    }
    if (count <= 24) {
      pts.forEach((p) => {
        doc.setFillColor(...serie.color);
        doc.circle(p.px, p.py, 0.75, 'F');
      });
    }
  });

  // Sparse X labels
  const labelStep = Math.max(1, Math.ceil(count / 10));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.9);
  doc.setTextColor(...PDF_COLORS.charcoal);
  for (let i = 0; i < count; i += labelStep) {
    const lx = count > 1 ? left + i * stepX : left + chartW / 2;
    doc.text(truncateLabel(opts.labels[i], 10), lx, bottom + 3.8, { align: 'center' });
  }

  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(left, bottom, right, bottom);

  // Legend
  let lx = opts.x + 4;
  const ly = opts.y + opts.h - 4.2;
  opts.series.forEach((serie) => {
    doc.setDrawColor(...serie.color);
    doc.setLineWidth(0.9);
    doc.line(lx, ly - 1.1, lx + 4.5, ly - 1.1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(serie.name, lx + 5.8, ly - 0.2);
    lx += doc.getTextWidth(serie.name) + 12;
  });
}

/** Real-coordinates scatter map preview (ONLY plots actual lat/lng records) */
export function drawPdfGeoScatterPreview(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    points: Array<{ lat: number; lng: number; isVacant?: boolean; hasDivergence?: boolean }>;
    missingCount: number;
  }
): void {
  const { innerTop } = drawCardShell(
    doc,
    opts.x,
    opts.y,
    opts.w,
    opts.h,
    opts.title,
    `${formatNumber(opts.points.length)} pontos geolocalizados reais · ${formatNumber(opts.missingCount)} sem coordenadas`
  );

  if (opts.points.length === 0) {
    drawEmptyNotice(
      doc,
      opts.x,
      opts.y,
      opts.w,
      opts.h,
      'Nenhum registro possui latitude/longitude válida na base atual.'
    );
    return;
  }

  const lats = opts.points.map((p) => p.lat);
  const lngs = opts.points.map((p) => p.lng);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  let minLng = Math.min(...lngs);
  let maxLng = Math.max(...lngs);
  if (minLat === maxLat) {
    minLat -= 0.05;
    maxLat += 0.05;
  }
  if (minLng === maxLng) {
    minLng -= 0.05;
    maxLng += 0.05;
  }

  const plotX = opts.x + 12;
  const plotY = innerTop + 2;
  const plotW = opts.w - 18;
  const plotH = opts.y + opts.h - innerTop - 13;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.25);
  doc.rect(plotX, plotY, plotW, plotH, 'FD');

  // Coordinate gridlines
  doc.setDrawColor(232, 236, 240);
  doc.setLineWidth(0.15);
  for (let i = 1; i <= 3; i++) {
    doc.line(plotX, plotY + (plotH * i) / 4, plotX + plotW, plotY + (plotH * i) / 4);
    doc.line(plotX + (plotW * i) / 4, plotY, plotX + (plotW * i) / 4, plotY + plotH);
  }

  // Sample up to 3000 points for crisp vector PDF performance
  const step = Math.max(1, Math.floor(opts.points.length / 3000));
  for (let i = 0; i < opts.points.length; i += step) {
    const p = opts.points[i];
    const px = plotX + 2 + ((p.lng - minLng) / (maxLng - minLng)) * (plotW - 4);
    const py = plotY + plotH - 2 - ((p.lat - minLat) / (maxLat - minLat)) * (plotH - 4);

    if (p.hasDivergence) doc.setFillColor(...PDF_COLORS.amber);
    else if (p.isVacant) doc.setFillColor(...PDF_COLORS.gray);
    else doc.setFillColor(...PDF_COLORS.red);

    doc.circle(px, py, 0.55, 'F');
  }

  // Axis labels
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.7);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(maxLat.toFixed(3), plotX - 1, plotY + 2, { align: 'right' });
  doc.text(minLat.toFixed(3), plotX - 1, plotY + plotH, { align: 'right' });
  doc.text(minLng.toFixed(3), plotX, plotY + plotH + 3.2);
  doc.text(maxLng.toFixed(3), plotX + plotW, plotY + plotH + 3.2, { align: 'right' });

  // Legend
  const ly = opts.y + opts.h - 4;
  let lx = opts.x + 12;
  const items: Array<{ label: string; color: [number, number, number] }> = [
    { label: 'Ativo / Regular', color: PDF_COLORS.red },
    { label: 'Vago / Sem resp.', color: PDF_COLORS.gray },
    { label: 'Com divergência', color: PDF_COLORS.amber },
  ];
  items.forEach((it) => {
    doc.setFillColor(...it.color);
    doc.circle(lx + 1, ly - 1, 1, 'F');
    doc.setFontSize(5.2);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(it.label, lx + 3.2, ly - 0.1);
    lx += doc.getTextWidth(it.label) + 9;
  });
}

/** Vector Transfer Matrix Heatmap Preview (Origin × Destination) */
export function drawPdfMatrixHeatmap(
  doc: jsPDF,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    subtitle?: string;
    rowLabels: string[];
    colLabels: string[];
    values: number[][];
  }
): void {
  const { innerTop } = drawCardShell(doc, opts.x, opts.y, opts.w, opts.h, opts.title, opts.subtitle);
  if (opts.rowLabels.length === 0 || opts.colLabels.length === 0) {
    drawEmptyNotice(doc, opts.x, opts.y, opts.w, opts.h, 'Sem transferências entre executivos distintos.');
    return;
  }

  const rows = opts.rowLabels.slice(0, 10);
  const cols = opts.colLabels.slice(0, 10);
  const maxCell = Math.max(
    1,
    ...rows.flatMap((_, ri) => cols.map((__, ci) => opts.values[ri]?.[ci] ?? 0))
  );

  const labelW = Math.min(34, opts.w * 0.25);
  const headerH = 9;
  const gridX = opts.x + 4 + labelW;
  const gridY = innerTop + headerH;
  const gridW = opts.w - 8 - labelW;
  const gridH = opts.y + opts.h - 4 - gridY;
  const cw = gridW / cols.length;
  const ch = gridH / rows.length;

  // Column headers
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.6);
  doc.setTextColor(...PDF_COLORS.charcoal);
  cols.forEach((c, ci) => {
    doc.text(truncateLabel(c, 9), gridX + ci * cw + cw / 2, gridY - 2, { align: 'center' });
  });

  rows.forEach((r, ri) => {
    const ry = gridY + ri * ch;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.9);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(truncateLabel(r, 15), opts.x + 4, ry + ch / 2 + 1.2);

    cols.forEach((__, ci) => {
      const val = opts.values[ri]?.[ci] ?? 0;
      const ratio = val / maxCell;
      if (val > 0) {
        // Interpolate soft red -> Claro red
        const rCol = Math.round(254 - ratio * (254 - 230));
        const gCol = Math.round(226 - ratio * 226);
        const bCol = Math.round(226 - ratio * 226);
        doc.setFillColor(rCol, gCol, bCol);
      } else {
        doc.setFillColor(249, 250, 251);
      }
      doc.setDrawColor(...PDF_COLORS.border);
      doc.setLineWidth(0.15);
      doc.rect(gridX + ci * cw, ry, cw, ch, 'FD');

      if (val > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5);
        doc.setTextColor(...(ratio > 0.5 ? PDF_COLORS.white : PDF_COLORS.graphite));
        doc.text(formatNumber(val), gridX + ci * cw + cw / 2, ry + ch / 2 + 1.4, { align: 'center' });
      }
    });
  });
}
