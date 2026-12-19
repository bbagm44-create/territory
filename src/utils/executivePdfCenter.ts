import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AuditEvent,
  ComparisonResult,
  DashboardKPIs,
  ExecutiveProfile,
  ImportBatch,
  ModuleId,
  NormalizedRecord,
  PortfolioSummary,
} from '../types/territory';
import { MovementCenterResult } from '../engine/movementCenterEngine';
import { PerformanceComputationResult } from '../engine/commercialPerformanceEngine';
import { MduDatasetResult, MDU_STATUS_LIST } from '../engine/mduEngine';
import { formatDateTime, formatNumber, formatPercent } from './formatters';
import {
  drawPdfComboChart,
  drawPdfDonutChart,
  drawPdfGeoScatterPreview,
  drawPdfGroupedBarChart,
  drawPdfHorizontalBarChart,
  drawPdfLineChart,
  drawPdfMatrixHeatmap,
  drawPdfVerticalBarChart,
  PDF_COLORS,
  PDF_PALETTE,
} from './pdfVectorCharts';

export type ExecutiveReportType =
  | 'completo'
  | 'tela_atual'
  | 'territorial'
  | 'carteiras'
  | 'executivos'
  | 'movimentacoes'
  | 'comparativo'
  | 'auditoria'
  | 'performance'
  | 'mdu';

export type ReportDataScope = 'completa' | 'filtrada';

export interface ReportCatalogItem {
  id: ExecutiveReportType;
  label: string;
  shortLabel: string;
  description: string;
  orientationLabel: string;
  requiresComparison?: boolean;
  requiresMdu?: boolean;
}

export const EXECUTIVE_REPORT_CATALOG: ReportCatalogItem[] = [
  {
    id: 'completo',
    label: 'Relatório Executivo Completo',
    shortLabel: 'Executivo Completo',
    description:
      'Capa institucional, sumário e todas as 15 seções com gráficos vetoriais, análises automáticas e anexos integrais.',
    orientationLabel: 'Retrato + Paisagem',
  },
  {
    id: 'tela_atual',
    label: 'Relatório da Tela Atual',
    shortLabel: 'Tela Atual',
    description:
      'Gera automaticamente o relatório focado no módulo atualmente aberto na plataforma.',
    orientationLabel: 'Automático',
  },
  {
    id: 'territorial',
    label: 'Relatório de Inteligência Territorial',
    shortLabel: 'Territorial',
    description:
      'Distribuição por cidade, UF, regional, bairros, cobertura de coordenadas e concentração territorial.',
    orientationLabel: 'Paisagem',
  },
  {
    id: 'carteiras',
    label: 'Relatório de Gestão de Carteiras',
    shortLabel: 'Carteiras',
    description:
      'Resumo de carteiras, volume por executivo, vacância, sem responsável, divergências e movimentações.',
    orientationLabel: 'Paisagem',
  },
  {
    id: 'executivos',
    label: 'Relatório de Executivos',
    shortLabel: 'Executivos',
    description:
      'Desempenho e distribuição territorial por executivo e coordenador, entradas, saídas e alertas.',
    orientationLabel: 'Paisagem',
  },
  {
    id: 'movimentacoes',
    label: 'Relatório de Movimentações',
    shortLabel: 'Movimentações',
    description:
      'Validação de chaves, classificação de 7 status, matriz origem × destino e rastreamento por executivo.',
    orientationLabel: 'Paisagem',
    requiresComparison: true,
  },
  {
    id: 'comparativo',
    label: 'Relatório de Comparativo Mensal',
    shortLabel: 'Comparativo Mensal',
    description:
      'Comparação direta entre dois períodos com deltas de volume, cidades, carteiras e alterações cadastrais.',
    orientationLabel: 'Paisagem',
    requiresComparison: true,
  },
  {
    id: 'auditoria',
    label: 'Relatório de Auditoria',
    shortLabel: 'Auditoria',
    description:
      'Eventos de auditoria por severidade e tipo, divergências cadastrais, duplicidades e chaves ausentes.',
    orientationLabel: 'Paisagem',
  },
  {
    id: 'performance',
    label: 'Relatório de Performance Comercial',
    shortLabel: 'Performance Comercial',
    description:
      'Gráficos combinados por coordenador e executivo, linha de conversão (%), fórmula e matriz completa.',
    orientationLabel: 'Paisagem',
  },
  {
    id: 'mdu',
    label: 'Relatório MDU',
    shortLabel: 'MDU — Vendas',
    description:
      'Integridade das 9 abas, Vendas Brutas vs Instalações, canais, evolução diária, confronto e conflitos.',
    orientationLabel: 'Paisagem',
    requiresMdu: true,
  },
];

export interface ExecutivePdfInput {
  reportType: ExecutiveReportType;
  scope: ReportDataScope;
  activeModule: ModuleId;
  activeBatch: ImportBatch | null;
  allBatches: ImportBatch[];
  records: NormalizedRecord[];
  baseBatch: ImportBatch | null;
  targetBatch: ImportBatch | null;
  baseRecords: NormalizedRecord[];
  targetRecords: NormalizedRecord[];
  comparison: ComparisonResult | null;
  movementCenter: MovementCenterResult | null;
  kpis: DashboardKPIs;
  executiveProfiles: ExecutiveProfile[];
  portfolioSummaries: PortfolioSummary[];
  auditEvents: AuditEvent[];
  performance: PerformanceComputationResult | null;
  mdu: MduDatasetResult | null;
  filterDescription: string;
  includeFullAppendices: boolean;
  onProgress?: (percent: number, stage: string) => void;
  returnDoc?: boolean; // Used only for programmatic verification
}

interface TocEntry {
  number: string;
  title: string;
  page: number;
}

const MODULE_LABELS: Record<ModuleId, string> = {
  dashboard: 'Dashboard Executivo',
  movimentacoes: 'Central de Movimentação',
  performance: 'Performance Comercial',
  mdu: 'MDU — Inteligência e Auditoria de Vendas',
  territorial: 'Inteligência Territorial',
  mapa: 'Mapa de Endereços',
  carteiras: 'Gestão de Carteiras',
  executivos: 'Executivos',
  imoveis: 'Distribuição de Imóveis',
  comparativo: 'Comparativo Mensal',
  auditoria: 'Auditoria de Movimentações',
  relatorios: 'Relatórios',
  importacao: 'Importação de Bases',
};

function yieldTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function safeFilePart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

function getLastY(doc: jsPDF, fallback = 40): number {
  return (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;
}

function getPageSize(doc: jsPDF): { w: number; h: number } {
  return {
    w: doc.internal.pageSize.getWidth(),
    h: doc.internal.pageSize.getHeight(),
  };
}

function resolveEffectiveReportType(type: ExecutiveReportType, activeModule: ModuleId): ExecutiveReportType {
  if (type !== 'tela_atual') return type;
  switch (activeModule) {
    case 'territorial':
    case 'mapa':
      return 'territorial';
    case 'carteiras':
      return 'carteiras';
    case 'executivos':
      return 'executivos';
    case 'movimentacoes':
      return 'movimentacoes';
    case 'comparativo':
      return 'comparativo';
    case 'auditoria':
      return 'auditoria';
    case 'performance':
      return 'performance';
    case 'mdu':
      return 'mdu';
    default:
      return 'completo';
  }
}

/** Vector Claro brand mark */
function drawClaroLogoMark(doc: jsPDF, cx: number, cy: number, radius: number) {
  doc.setFillColor(...PDF_COLORS.red);
  doc.circle(cx, cy, radius, 'F');
  doc.setDrawColor(...PDF_COLORS.white);
  doc.setLineWidth(radius * 0.14);
  doc.circle(cx - radius * 0.14, cy + radius * 0.14, radius * 0.36, 'S');
  // Rays
  doc.setLineWidth(radius * 0.12);
  doc.line(cx + radius * 0.2, cy - radius * 0.56, cx + radius * 0.2, cy - radius * 0.26);
  doc.line(cx + radius * 0.36, cy - radius * 0.36, cx + radius * 0.58, cy - radius * 0.54);
  doc.line(cx + radius * 0.38, cy - radius * 0.04, cx + radius * 0.65, cy - radius * 0.04);
}

/** Institutional Cover Page (Portrait A4) */
function drawCoverPage(
  doc: jsPDF,
  title: string,
  subtitle: string,
  periodLabel: string,
  scopeLabel: string,
  generatedAt: string,
  input: ExecutivePdfInput
) {
  const { w, h } = getPageSize(doc);

  // Clean white canvas + institutional red left stripe & top accent
  doc.setFillColor(...PDF_COLORS.white);
  doc.rect(0, 0, w, h, 'F');
  doc.setFillColor(...PDF_COLORS.red);
  doc.rect(0, 0, 12, h, 'F');
  doc.rect(12, 0, w - 12, 5, 'F');

  // Brand lockup
  drawClaroLogoMark(doc, 32, 34, 9.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('CLARO TERRITORY INTELLIGENCE', 46, 32.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text('Plataforma Corporativa de Business Intelligence, Gestão Territorial e Auditoria Comercial', 46, 38.5);

  // Divider
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.5);
  doc.line(24, 54, w - 20, 54);

  // Scope tag (plain subtle box)
  doc.setFillColor(...PDF_COLORS.redSoft);
  doc.setDrawColor(254, 202, 202);
  doc.roundedRect(24, 72, 76, 8, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_COLORS.red);
  doc.text(`MODALIDADE: ${scopeLabel.toUpperCase()}`, 28, 77.3);

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...PDF_COLORS.graphite);
  const titleLines = doc.splitTextToSize(title, w - 48);
  doc.text(titleLines, 24, 96);

  const afterTitleY = 96 + titleLines.length * 10.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(...PDF_COLORS.gray);
  const subLines = doc.splitTextToSize(subtitle, w - 50);
  doc.text(subLines, 24, afterTitleY + 2);

  // Red rule
  doc.setFillColor(...PDF_COLORS.red);
  doc.rect(24, afterTitleY + subLines.length * 6 + 6, 36, 1.6, 'F');

  // Metadata card
  const metaY = 152;
  doc.setFillColor(...PDF_COLORS.bg);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.roundedRect(24, metaY, w - 44, 44, 2, 2, 'FD');

  const metaCols = [
    { label: 'PERÍODO ANALISADO', value: periodLabel },
    { label: 'DATA E HORA DE GERAÇÃO', value: generatedAt },
    { label: 'REGISTROS NO RELATÓRIO', value: formatNumber(input.records.length) },
    { label: 'FILTROS APLICADOS', value: input.filterDescription || 'Base completa sem filtros' },
  ];
  metaCols.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const mx = 30 + col * 82;
    const my = metaY + 11 + row * 19;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(m.label, mx, my);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.graphite);
    const vLines = doc.splitTextToSize(m.value, 76);
    doc.text(vLines.slice(0, 2), mx, my + 5.5);
  });

  // Source workbooks table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('BASES DE DADOS UTILIZADAS', 24, 210);

  const batchesRows =
    input.allBatches.length > 0
      ? input.allBatches.map((b) => [
          b.fileName,
          b.periodLabel,
          formatNumber(b.sheets.length),
          formatNumber(b.totalProcessedRows),
          `${b.integrityPercent.toFixed(1)}%`,
        ])
      : [['Nenhuma base importada na sessão atual', '—', '0', '0', '—']];

  autoTable(doc, {
    startY: 213,
    head: [['Arquivo de origem', 'Período', 'Abas', 'Registros', 'Integridade']],
    body: batchesRows.slice(0, 8),
    theme: 'grid',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5, textColor: PDF_COLORS.charcoal },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    margin: { left: 24, right: 20 },
  });

  // Footer disclaimer on cover
  doc.setDrawColor(...PDF_COLORS.border);
  doc.line(24, h - 22, w - 20, h - 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(
    'Documento gerado integralmente no navegador a partir dos dados reais importados na plataforma Claro Territory Intelligence. Nenhuma informação foi estimada ou substituída por dados fictícios.',
    24,
    h - 15,
    { maxWidth: w - 44 }
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PDF_COLORS.red);
  doc.text('USO EXECUTIVO E CORPORATIVO', w - 20, h - 9, { align: 'right' });
}

/** Reserve Table of Contents page (portrait) */
function drawTocShell(doc: jsPDF, reportTitle: string): number {
  doc.addPage('a4', 'portrait');
  const tocPage = doc.getNumberOfPages();
  const { w } = getPageSize(doc);

  doc.setFillColor(...PDF_COLORS.red);
  doc.rect(14, 18, 28, 1.4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('Sumário Executivo', 14, 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(`Navegação das seções do documento: ${reportTitle}`, 14, 34);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.line(14, 38, w - 14, 38);
  return tocPage;
}

/** Stamp exact page numbers into the reserved ToC page(s) */
function populateTocPage(doc: jsPDF, tocPage: number, entries: TocEntry[]) {
  doc.setPage(tocPage);
  const { w } = getPageSize(doc);
  let y = 48;
  const rowStep = entries.length > 14 ? 11.5 : 13;

  entries.forEach((entry) => {
    doc.setFillColor(...PDF_COLORS.redSoft);
    doc.roundedRect(14, y - 5.2, 11, 7, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COLORS.red);
    doc.text(entry.number, 19.5, y - 0.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(entry.title, 29, y - 0.5);

    // Dotted leader
    const titleW = doc.getTextWidth(entry.title);
    const numStr = `Pág. ${entry.page}`;
    const numW = doc.getTextWidth(numStr);
    const dotStart = 31 + titleW;
    const dotEnd = w - 16 - numW;
    if (dotEnd > dotStart + 6) {
      doc.setDrawColor(209, 213, 219);
      doc.setLineDashPattern([0.6, 1.4], 0);
      doc.line(dotStart, y - 0.8, dotEnd, y - 0.8);
      doc.setLineDashPattern([], 0);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...PDF_COLORS.charcoal);
    doc.text(numStr, w - 14, y - 0.5, { align: 'right' });

    y += rowStep;
  });
}

/** Section header banner */
function startSection(
  doc: jsPDF,
  toc: TocEntry[],
  number: string,
  title: string,
  subtitle: string,
  orientation: 'portrait' | 'landscape' = 'landscape'
): number {
  doc.addPage('a4', orientation);
  const page = doc.getNumberOfPages();
  toc.push({ number, title, page });

  const { w } = getPageSize(doc);
  doc.setFillColor(...PDF_COLORS.red);
  doc.rect(12, 16, 10, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.white);
  doc.text(number, 17, 21.4, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(title, 25, 20.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(subtitle, 25, 24.6);

  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.35);
  doc.line(12, 27.5, w - 12, 27.5);
  return 31;
}

/** Crisp KPI row strip drawn natively */
function drawKpiStrip(
  doc: jsPDF,
  y: number,
  items: Array<{ label: string; value: string; accent?: boolean; hint?: string }>,
  colsPerRow = 6
): number {
  const { w } = getPageSize(doc);
  const marginX = 12;
  const gap = 2.8;
  const totalW = w - marginX * 2;
  const rows = Math.ceil(items.length / colsPerRow);
  const cardH = 15.5;

  for (let r = 0; r < rows; r++) {
    const slice = items.slice(r * colsPerRow, (r + 1) * colsPerRow);
    const cardW = (totalW - gap * (colsPerRow - 1)) / colsPerRow;
    slice.forEach((item, idx) => {
      const cx = marginX + idx * (cardW + gap);
      const cy = y + r * (cardH + gap);

      doc.setFillColor(...PDF_COLORS.bg);
      doc.setDrawColor(...(item.accent ? PDF_COLORS.red : PDF_COLORS.border));
      doc.setLineWidth(item.accent ? 0.45 : 0.25);
      doc.roundedRect(cx, cy, cardW, cardH, 1.4, 1.4, 'FD');

      if (item.accent) {
        doc.setFillColor(...PDF_COLORS.red);
        doc.rect(cx, cy, 1.4, cardH, 'F');
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(...PDF_COLORS.gray);
      doc.text(item.label.toUpperCase(), cx + 3.2, cy + 4.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...(item.accent ? PDF_COLORS.red : PDF_COLORS.graphite));
      doc.text(item.value, cx + 3.2, cy + 10.6);

      if (item.hint) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(4.9);
        doc.setTextColor(...PDF_COLORS.gray);
        doc.text(item.hint.slice(0, 32), cx + 3.2, cy + 13.8);
      }
    });
  }
  return y + rows * cardH + (rows - 1) * gap + 4;
}

/** Group helper for territorial / categorical distributions */
function countByField(
  records: NormalizedRecord[],
  getter: (r: NormalizedRecord) => string
): Array<{ label: string; value: number; pct: number }> {
  const map = new Map<string, number>();
  for (const r of records) {
    const key = getter(r).trim() || 'Não informado';
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  const total = records.length || 1;
  return Array.from(map.entries())
    .map(([label, value]) => ({ label, value, pct: (value / total) * 100 }))
    .sort((a, b) => b.value - a.value);
}

/** Derive strictly factual management insights from REAL data (zero invented causes) */
function buildFactualConclusions(input: ExecutivePdfInput): Array<{ heading: string; bullets: string[] }> {
  const { kpis, records, executiveProfiles, portfolioSummaries, comparison, movementCenter, performance, mdu } = input;
  const sections: Array<{ heading: string; bullets: string[] }> = [];

  // 1. Base & Principais indicadores
  const geoPct = kpis.totalRegistros > 0 ? (kpis.comCoordenadas / kpis.totalRegistros) * 100 : 0;
  const unassignedPct = kpis.totalRegistros > 0 ? (kpis.semResponsavel / kpis.totalRegistros) * 100 : 0;
  sections.push({
    heading: 'Principais Indicadores da Base',
    bullets: [
      `Foram consolidados ${formatNumber(kpis.totalRegistros)} registros, correspondendo a ${formatNumber(kpis.imoveisUnicos)} imóveis únicos e ${formatNumber(kpis.enderecosUnicos)} endereços únicos.`,
      `A operação abrange ${formatNumber(kpis.executivos)} executivos ativos, ${formatNumber(kpis.carteiras)} carteiras e ${formatNumber(kpis.cidades)} cidades.`,
      `Cobertura de geolocalização real: ${formatNumber(kpis.comCoordenadas)} registros com coordenadas (${formatPercent(geoPct)}) e ${formatNumber(kpis.semCoordenadas)} pendentes.`,
      `Registros sem responsável identificado: ${formatNumber(kpis.semResponsavel)} (${formatPercent(unassignedPct)} do total).`,
    ],
  });

  // 2. Executivos com maior volume
  if (executiveProfiles.length > 0) {
    const topExecs = [...executiveProfiles].sort((a, b) => b.totalImoveis - a.totalImoveis).slice(0, 5);
    const totalExecImoveis = executiveProfiles.reduce((s, e) => s + e.totalImoveis, 0) || 1;
    const top5Share = (topExecs.reduce((s, e) => s + e.totalImoveis, 0) / totalExecImoveis) * 100;
    sections.push({
      heading: 'Executivos com Maior Volume de Imóveis',
      bullets: [
        `Os 5 maiores executivos concentram ${formatPercent(top5Share)} dos imóveis atribuídos.`,
        ...topExecs.map(
          (e, i) =>
            `${i + 1}º ${e.name}: ${formatNumber(e.totalImoveis)} registros (${formatNumber(e.imoveisUnicos)} únicos), ${formatNumber(e.cidades.length)} cidades, ${formatNumber(e.vagos)} vagos e ${formatNumber(e.divergencias)} divergências.`
        ),
      ],
    });
  }

  // 3. Concentração territorial
  const cityDist = countByField(records, (r) => r.cidade);
  if (cityDist.length > 0) {
    const top3Cities = cityDist.slice(0, 3);
    const top3Pct = top3Cities.reduce((s, c) => s + c.pct, 0);
    const ufDist = countByField(records, (r) => r.uf);
    sections.push({
      heading: 'Concentração Territorial',
      bullets: [
        `As 3 cidades com maior volume concentram ${formatPercent(top3Pct)} da base: ${top3Cities.map((c) => `${c.label} (${formatNumber(c.value)} · ${formatPercent(c.pct)})`).join('; ')}.`,
        `Distribuição por UF abrange ${formatNumber(ufDist.length)} unidade(s) federativa(s), liderada por ${ufDist[0]?.label ?? '—'} (${formatNumber(ufDist[0]?.value ?? 0)} registros).`,
        `A maior carteira registrada é ${portfolioSummaries[0]?.name ?? '—'} com ${formatNumber(portfolioSummaries[0]?.totalImoveis ?? 0)} imóveis.`,
      ],
    });
  }

  // 4. Maiores movimentações
  if (movementCenter) {
    const s = movementCenter.stats;
    const topPair = movementCenter.matrix.pairs[0];
    const movBullets = [
      `Comparativo ${movementCenter.equivalence.basePeriodLabel} → ${movementCenter.equivalence.targetPeriodLabel}: ${formatNumber(s.mantidos)} mantidos, ${formatNumber(s.transferidos)} transferidos, ${formatNumber(s.novosRegistros)} novos, ${formatNumber(s.removidos)} removidos, ${formatNumber(s.atribuidos)} atribuídos e ${formatNumber(s.desocupados)} desocupados.`,
      `Foram detectados ${formatNumber(s.divergentes)} imóveis com divergência cadastral ou de identificação no cruzamento.`,
    ];
    if (topPair) {
      movBullets.push(
        `Maior fluxo individual de transferência: ${topPair.fromExecutive} → ${topPair.toExecutive} (${formatNumber(topPair.count)} imóveis).`
      );
    }
    if (s.comMudancaCarteira > 0) {
      movBullets.push(`${formatNumber(s.comMudancaCarteira)} imóveis apresentaram alteração de carteira entre os períodos.`);
    }
    sections.push({ heading: 'Maiores Movimentações Entre Períodos', bullets: movBullets });
  } else if (comparison) {
    sections.push({
      heading: 'Maiores Movimentações Entre Períodos',
      bullets: [
        `Comparativo ${comparison.basePeriodLabel} → ${comparison.targetPeriodLabel}: ${formatNumber(comparison.counts.transferidos)} transferidos, ${formatNumber(comparison.counts.novos)} novos, ${formatNumber(comparison.counts.removidos)} removidos e ${formatNumber(comparison.counts.divergentes)} divergentes.`,
      ],
    });
  }

  // 5. Indicadores comerciais
  if (performance) {
    const perfBullets = [
      `Total de condomínios analisados: ${formatNumber(performance.totals.totalCondominios)} (${performance.formulaDescription}).`,
    ];
    if (performance.hasCondominiosVendaMetric) {
      perfBullets.push(`Condomínios com venda registrados: ${formatNumber(performance.totals.condominiosComVenda)}.`);
    }
    if (performance.hasQtdVendasMetric) {
      perfBullets.push(`Quantidade de vendas mapeada: ${formatNumber(performance.totals.qtdVendas)}.`);
    }
    if (performance.totals.conversaoPct !== null) {
      perfBullets.push(`Conversão consolidada calculada: ${formatPercent(performance.totals.conversaoPct)}.`);
    }
    if (performance.byCoordinator.length > 0) {
      const topCoord = [...performance.byCoordinator].sort((a, b) => (b.conversaoPct ?? b.totalCondominios) - (a.conversaoPct ?? a.totalCondominios))[0];
      perfBullets.push(
        `Coordenação de destaque no critério selecionado: ${topCoord.coordenador} (${formatNumber(topCoord.totalCondominios)} condomínios${topCoord.conversaoPct !== null ? ` · ${formatPercent(topCoord.conversaoPct)}` : ''}).`
      );
    }
    sections.push({ heading: 'Indicadores Comerciais', bullets: perfBullets });
  }

  // 6. MDU
  if (mdu) {
    const mk = mdu.kpis;
    sections.push({
      heading: 'Inteligência e Auditoria MDU',
      bullets: [
        `Base MDU (${mdu.fileName}): ${formatNumber(mk.totalCondominios)} condomínios, ${formatNumber(mk.totalContratos)} contratos únicos, ${formatNumber(mk.vendasBrutas)} Vendas Brutas e ${formatNumber(mk.instalacoes)} Instalações (indicadores contabilizados separadamente).`,
        `Vendas Premium: ${formatNumber(mk.vendasPremium)} · Outros canais: ${formatNumber(mk.vendasOutrosCanais)}.`,
        `Confronto carteira × vendedor: ${formatNumber(mk.divergenciasAtribuicao)} ocorrências para conferência (${formatNumber(mk.vendasForaCarteira)} fora da carteira, ${formatNumber(mk.loginsNaoIdentificados)} logins não identificados, ${formatNumber(mk.imoveisVagosConflito)} em condomínios vagos).`,
        `Diagnóstico de registros: ${formatNumber(mk.duplicidadesExatas)} duplicidades exatas e ${formatNumber(mk.contratosMultiProdutos)} contratos com múltiplos produtos (nenhum registro foi ocultado).`,
      ],
    });
  }

  // 7. Divergências e pontos de atenção
  const attentionBullets: string[] = [];
  if (kpis.divergencias > 0) {
    attentionBullets.push(`${formatNumber(kpis.divergencias)} registros apresentam divergência cadastral na base ativa.`);
  }
  if (kpis.duplicidades > 0) {
    attentionBullets.push(`${formatNumber(kpis.duplicidades)} ocorrências de chave duplicada identificadas na mesma base.`);
  }
  if (kpis.semResponsavel > 0) {
    attentionBullets.push(`${formatNumber(kpis.semResponsavel)} imóveis encontram-se sem responsável atribuído.`);
  }
  if (kpis.semCoordenadas > 0) {
    attentionBullets.push(`${formatNumber(kpis.semCoordenadas)} registros ainda não possuem latitude/longitude para mapeamento.`);
  }
  if (mdu && mdu.kpis.loginsNaoIdentificados > 0) {
    attentionBullets.push(`${formatNumber(mdu.kpis.loginsNaoIdentificados)} registros MDU possuem login de vendedor sem correspondência na tabela confiável.`);
  }
  if (attentionBullets.length === 0) {
    attentionBullets.push('Nenhuma pendência crítica registrada nos indicadores verificados para o recorte atual.');
  }
  sections.push({
    heading: 'Divergências e Pontos que Exigem Atenção Gerencial',
    bullets: attentionBullets,
  });

  return sections;
}

// ============================================================
// SECTION RENDERERS
// ============================================================

function renderSection01Dashboard(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { kpis, records, executiveProfiles } = input;
  const startY = startSection(
    doc,
    toc,
    '01',
    'Dashboard Executivo',
    'Visão consolidada dos indicadores territoriais, carteiras, movimentações e qualidade cadastral.',
    'landscape'
  );

  const afterKpis = drawKpiStrip(
    doc,
    startY,
    [
      { label: 'Total registros', value: formatNumber(kpis.totalRegistros), accent: true },
      { label: 'Imóveis únicos', value: formatNumber(kpis.imoveisUnicos) },
      { label: 'Endereços únicos', value: formatNumber(kpis.enderecosUnicos) },
      { label: 'Executivos', value: formatNumber(kpis.executivos) },
      { label: 'Carteiras', value: formatNumber(kpis.carteiras) },
      { label: 'Cidades', value: formatNumber(kpis.cidades) },
      { label: 'Transferidos', value: formatNumber(kpis.transferidos) },
      { label: 'Novos', value: formatNumber(kpis.novos) },
      { label: 'Sem responsável', value: formatNumber(kpis.semResponsavel), accent: kpis.semResponsavel > 0 },
      { label: 'Divergências', value: formatNumber(kpis.divergencias), accent: kpis.divergencias > 0 },
      { label: 'Com coordenadas', value: formatNumber(kpis.comCoordenadas) },
      { label: 'Duplicidades', value: formatNumber(kpis.duplicidades) },
    ],
    6
  );

  // Two side-by-side vector charts
  const topExecs = [...executiveProfiles]
    .sort((a, b) => b.totalImoveis - a.totalImoveis)
    .slice(0, 10)
    .map((e) => ({ label: e.name, value: e.totalImoveis }));

  drawPdfHorizontalBarChart(doc, {
    x: 12,
    y: afterKpis + 1,
    w: 155,
    h: 72,
    title: 'Concentração de Imóveis por Executivo (Top 10)',
    subtitle: 'Volume de registros atribuídos na base selecionada',
    data: topExecs,
    defaultColor: PDF_COLORS.red,
    showPct: true,
  });

  const activeAssigned = records.filter((r) => !r.isUnassigned && !r.isVacant && !r.hasDivergence).length;
  const vacantOnly = records.filter((r) => r.isVacant).length;
  const unassignedOnly = records.filter((r) => r.isUnassigned && !r.isVacant).length;
  const divergentOnly = records.filter((r) => r.hasDivergence).length;

  drawPdfDonutChart(doc, {
    x: 171,
    y: afterKpis + 1,
    w: 114,
    h: 72,
    title: 'Composição Operacional da Base',
    subtitle: 'Proporção por situação cadastral',
    centerLabel: 'Registros',
    data: [
      { label: 'Ativos regulares', value: activeAssigned, color: PDF_COLORS.graphite },
      { label: 'Vagos', value: vacantOnly, color: PDF_COLORS.slate },
      { label: 'Sem responsável', value: unassignedOnly, color: PDF_COLORS.amber },
      { label: 'Com divergência', value: divergentOnly, color: PDF_COLORS.red },
    ],
  });

  // Mini city bar chart below
  const cityDist = countByField(records, (r) => r.cidade).slice(0, 10);
  drawPdfVerticalBarChart(doc, {
    x: 12,
    y: afterKpis + 77,
    w: 273,
    h: 55,
    title: 'Distribuição nas 10 Principais Cidades',
    subtitle: 'Quantidade de registros e participação percentual',
    data: cityDist,
    defaultColor: PDF_COLORS.graphite,
    showPct: true,
    maxItems: 10,
  });
}

function renderSection02Territorial(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { records } = input;
  const startY = startSection(
    doc,
    toc,
    '02',
    'Inteligência Territorial',
    'Concentração geográfica por cidade, UF, regional e bairro com base nos registros reais importados.',
    'landscape'
  );

  const cityDist = countByField(records, (r) => r.cidade);
  const ufDist = countByField(records, (r) => r.uf);
  const regDist = countByField(records, (r) => r.regional);
  const bairroDist = countByField(records, (r) => r.bairro);

  drawPdfHorizontalBarChart(doc, {
    x: 12,
    y: startY,
    w: 134,
    h: 66,
    title: 'Top 10 Cidades',
    data: cityDist.slice(0, 10),
    defaultColor: PDF_COLORS.red,
    showPct: true,
  });

  drawPdfDonutChart(doc, {
    x: 150,
    y: startY,
    w: 135,
    h: 66,
    title: 'Distribuição por UF',
    centerLabel: 'Registros',
    data: ufDist.slice(0, 7).map((d, i) => ({ ...d, color: PDF_PALETTE[i % PDF_PALETTE.length] })),
  });

  drawPdfVerticalBarChart(doc, {
    x: 12,
    y: startY + 70,
    w: 134,
    h: 58,
    title: 'Distribuição por Regional',
    data: regDist.slice(0, 8),
    defaultColor: PDF_COLORS.graphite,
    showPct: true,
  });

  drawPdfHorizontalBarChart(doc, {
    x: 150,
    y: startY + 70,
    w: 135,
    h: 58,
    title: 'Top 8 Bairros',
    data: bairroDist.slice(0, 8),
    defaultColor: PDF_COLORS.teal,
    showPct: true,
  });

  // Detailed City Table on next page
  doc.addPage('a4', 'landscape');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(`Tabela Territorial Completa por Cidade (${formatNumber(cityDist.length)} cidades)`, 12, 20);

  const cityRows = cityDist.map((c, idx) => {
    const cityRecs = records.filter((r) => (r.cidade.trim() || 'Não informado') === c.label);
    const uniqueProps = new Set(cityRecs.map((r) => r.codigoKey).filter(Boolean)).size;
    const execs = new Set(cityRecs.map((r) => r.executivo).filter((e) => e && e !== 'Sem responsável')).size;
    const geo = cityRecs.filter((r) => r.hasCoordinates).length;
    const vagos = cityRecs.filter((r) => r.isVacant).length;
    const div = cityRecs.filter((r) => r.hasDivergence).length;
    return [
      `${idx + 1}º`,
      c.label,
      formatNumber(c.value),
      formatPercent(c.pct),
      formatNumber(uniqueProps),
      formatNumber(execs),
      formatNumber(geo),
      formatNumber(vagos),
      formatNumber(div),
    ];
  });

  autoTable(doc, {
    startY: 24,
    head: [['Pos.', 'Cidade', 'Registros', 'Part. (%)', 'Imóveis únicos', 'Executivos', 'Geolocalizados', 'Vagos', 'Divergências']],
    body: cityRows,
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 6.8, cellPadding: 1.8 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection03Map(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { records } = input;
  const startY = startSection(
    doc,
    toc,
    '03',
    'Mapeamento de Endereços',
    'Cobertura real de geolocalização (arquivo original e OpenStreetMap Nominatim), sem coordenadas inventadas.',
    'landscape'
  );

  const fromFile = records.filter((r) => r.coordSource === 'file').length;
  const fromOsm = records.filter((r) => r.coordSource === 'nominatim').length;
  const noCoord = records.filter((r) => !r.hasCoordinates).length;
  const geoTotal = fromFile + fromOsm;
  const pctGeo = records.length > 0 ? (geoTotal / records.length) * 100 : 0;

  const afterKpis = drawKpiStrip(
    doc,
    startY,
    [
      { label: 'Total registros', value: formatNumber(records.length) },
      { label: 'Com coordenadas', value: formatNumber(geoTotal), accent: true },
      { label: 'Taxa cobertura', value: formatPercent(pctGeo) },
      { label: 'Origem arquivo', value: formatNumber(fromFile) },
      { label: 'Origem Nominatim', value: formatNumber(fromOsm) },
      { label: 'Sem coordenadas', value: formatNumber(noCoord) },
    ],
    6
  );

  const pts = records
    .filter((r) => r.hasCoordinates && r.latitude !== null && r.longitude !== null)
    .map((r) => ({
      lat: r.latitude as number,
      lng: r.longitude as number,
      isVacant: r.isVacant || r.isUnassigned,
      hasDivergence: r.hasDivergence,
    }));

  drawPdfGeoScatterPreview(doc, {
    x: 12,
    y: afterKpis + 1,
    w: 170,
    h: 112,
    title: 'Dispersão Geográfica Real (Latitude × Longitude)',
    points: pts,
    missingCount: noCoord,
  });

  drawPdfDonutChart(doc, {
    x: 186,
    y: afterKpis + 1,
    w: 99,
    h: 54,
    title: 'Origem das Coordenadas',
    centerLabel: 'Registros',
    data: [
      { label: 'Planilha original', value: fromFile, color: PDF_COLORS.graphite },
      { label: 'OpenStreetMap', value: fromOsm, color: PDF_COLORS.teal },
      { label: 'Sem coordenada', value: noCoord, color: PDF_COLORS.red },
    ],
  });

  const missingByCity = countByField(
    records.filter((r) => !r.hasCoordinates),
    (r) => r.cidade
  ).slice(0, 7);

  drawPdfHorizontalBarChart(doc, {
    x: 186,
    y: afterKpis + 59,
    w: 99,
    h: 54,
    title: 'Pendências de Coordenada por Cidade',
    data: missingByCity,
    defaultColor: PDF_COLORS.amber,
    showPct: false,
  });
}

function renderSection04Portfolios(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { portfolioSummaries } = input;
  const startY = startSection(
    doc,
    toc,
    '04',
    'Gestão de Carteiras',
    'Consolidado das carteiras comerciais com volume, executivos alocados, vacância, divergências e fluxo.',
    'landscape'
  );

  const sorted = [...portfolioSummaries].sort((a, b) => b.totalImoveis - a.totalImoveis);
  drawPdfHorizontalBarChart(doc, {
    x: 12,
    y: startY,
    w: 138,
    h: 64,
    title: 'Volume de Imóveis por Carteira (Top 10)',
    data: sorted.slice(0, 10).map((p) => ({ label: p.name, value: p.totalImoveis })),
    defaultColor: PDF_COLORS.red,
    showPct: true,
  });

  drawPdfGroupedBarChart(doc, {
    x: 154,
    y: startY,
    w: 131,
    h: 64,
    title: 'Qualidade por Carteira (Top 7)',
    seriesNames: ['Vagos', 'Sem responsável', 'Divergências'],
    seriesColors: [PDF_COLORS.slate, PDF_COLORS.amber, PDF_COLORS.red],
    data: sorted.slice(0, 7).map((p) => ({
      label: p.name,
      series: [p.vagos, p.semResponsavel, p.divergencias],
    })),
  });

  autoTable(doc, {
    startY: startY + 69,
    head: [[
      'Carteira',
      'Total imóveis',
      'Únicos',
      'End. únicos',
      'Executivos',
      'Cidades',
      'Vagos',
      'Sem resp.',
      'Divergências',
      'Recebidos',
      'Transf.',
      'Novos',
      'Remov.',
    ]],
    body: sorted.map((p) => [
      p.name,
      formatNumber(p.totalImoveis),
      formatNumber(p.imoveisUnicos),
      formatNumber(p.enderecosUnicos),
      formatNumber(p.executivos.length),
      formatNumber(p.cidades.length),
      formatNumber(p.vagos),
      formatNumber(p.semResponsavel),
      formatNumber(p.divergencias),
      formatNumber(p.recebidos),
      formatNumber(p.transferidos),
      formatNumber(p.novos),
      formatNumber(p.removidos),
    ]),
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 6.5 },
    bodyStyles: { fontSize: 6.4, cellPadding: 1.5 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right' },
      12: { halign: 'right' },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection05Executives(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { executiveProfiles } = input;
  const startY = startSection(
    doc,
    toc,
    '05',
    'Análise de Executivos',
    'Distribuição individual de imóveis, cobertura territorial, movimentações e apontamentos por executivo.',
    'landscape'
  );

  const sorted = [...executiveProfiles].sort((a, b) => b.totalImoveis - a.totalImoveis);
  drawPdfHorizontalBarChart(doc, {
    x: 12,
    y: startY,
    w: 145,
    h: 64,
    title: 'Ranking de Volume por Executivo (Top 10)',
    data: sorted.slice(0, 10).map((e) => ({ label: e.name, value: e.totalImoveis })),
    defaultColor: PDF_COLORS.red,
    showPct: true,
  });

  drawPdfGroupedBarChart(doc, {
    x: 161,
    y: startY,
    w: 124,
    h: 64,
    title: 'Movimentação por Executivo (Top 7)',
    seriesNames: ['Recebidos', 'Transferidos', 'Novos'],
    seriesColors: [PDF_COLORS.teal, PDF_COLORS.red, PDF_COLORS.blue],
    data: sorted.slice(0, 7).map((e) => ({
      label: e.name,
      series: [e.recebidos, e.transferidos, e.novos],
    })),
  });

  autoTable(doc, {
    startY: startY + 69,
    head: [[
      'Executivo',
      'Coordenador(es)',
      'Total imóveis',
      'Únicos',
      'Carteiras',
      'Cidades',
      'Geoloc.',
      'Vagos',
      'Diverg.',
      'Receb.',
      'Transf.',
      'Novos',
      'Remov.',
    ]],
    body: sorted.map((e) => [
      e.name,
      e.coordenadores.join(', ') || '—',
      formatNumber(e.totalImoveis),
      formatNumber(e.imoveisUnicos),
      formatNumber(e.carteiras.length),
      formatNumber(e.cidades.length),
      formatNumber(e.comCoordenadas),
      formatNumber(e.vagos),
      formatNumber(e.divergencias),
      formatNumber(e.recebidos),
      formatNumber(e.transferidos),
      formatNumber(e.novos),
      formatNumber(e.removidos),
    ]),
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 6.4 },
    bodyStyles: { fontSize: 6.2, cellPadding: 1.5 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right' },
      12: { halign: 'right' },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection06Properties(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { records, kpis } = input;
  const startY = startSection(
    doc,
    toc,
    '06',
    'Distribuição de Imóveis',
    'Diagnóstico de unicidade, tipos de imóvel, chaves ausentes, duplicidades e situação de atribuição.',
    'landscape'
  );

  const missingCode = records.filter((r) => r.hasMissingCode).length;
  const duplicates = records.filter((r) => r.isDuplicateInBatch).length;
  const vacant = records.filter((r) => r.isVacant).length;
  const unassigned = records.filter((r) => r.isUnassigned).length;

  const afterKpis = drawKpiStrip(
    doc,
    startY,
    [
      { label: 'Total registros', value: formatNumber(records.length) },
      { label: 'Imóveis únicos', value: formatNumber(kpis.imoveisUnicos), accent: true },
      { label: 'Endereços únicos', value: formatNumber(kpis.enderecosUnicos) },
      { label: 'Chave ausente', value: formatNumber(missingCode) },
      { label: 'Duplicidades', value: formatNumber(duplicates) },
      { label: 'Vagos / Sem resp.', value: `${formatNumber(vacant)} / ${formatNumber(unassigned)}` },
    ],
    6
  );

  const tipoDist = countByField(records, (r) => r.tipoImovel);
  const statusDist = countByField(records, (r) => r.status);
  const sheetDist = countByField(records, (r) => r.sheetName);

  drawPdfDonutChart(doc, {
    x: 12,
    y: afterKpis + 1,
    w: 134,
    h: 58,
    title: 'Distribuição por Tipo de Imóvel',
    centerLabel: 'Registros',
    data: tipoDist.slice(0, 6).map((d, i) => ({ ...d, color: PDF_PALETTE[i % PDF_PALETTE.length] })),
  });

  drawPdfHorizontalBarChart(doc, {
    x: 150,
    y: afterKpis + 1,
    w: 135,
    h: 58,
    title: 'Distribuição por Status Cadastral',
    data: statusDist.slice(0, 8),
    defaultColor: PDF_COLORS.graphite,
    showPct: true,
  });

  drawPdfVerticalBarChart(doc, {
    x: 12,
    y: afterKpis + 63,
    w: 273,
    h: 54,
    title: 'Origem dos Registros por Aba do Arquivo',
    data: sheetDist.slice(0, 12),
    defaultColor: PDF_COLORS.red,
    showPct: true,
  });
}

function renderSection07Movements(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { movementCenter } = input;
  const startY = startSection(
    doc,
    toc,
    '07',
    'Central de Movimentação',
    'Cruzamento completo entre dois períodos importados com validação de chaves, 7 classificações e matriz de transferências.',
    'landscape'
  );

  if (!movementCenter) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(
      'Para gerar a análise completa de movimentações, importe pelo menos dois períodos distintos (ex.: outubro.xlsx e novembro.xlsx) e selecione o par comparativo.',
      12,
      startY + 12,
      { maxWidth: 260 }
    );
    return;
  }

  const { equivalence, stats, matrix, executivesList, trackingByExecutive } = movementCenter;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(
    `Comparativo: ${equivalence.basePeriodLabel} (${equivalence.baseFileName})  →  ${equivalence.targetPeriodLabel} (${equivalence.targetFileName})`,
    12,
    startY + 1
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(`Validação de chave: ${equivalence.equivalenceNote}`, 12, startY + 5);

  const afterKpis = drawKpiStrip(
    doc,
    startY + 8,
    [
      { label: 'Mantidos', value: formatNumber(stats.mantidos) },
      { label: 'Transferidos', value: formatNumber(stats.transferidos), accent: true },
      { label: 'Novos', value: formatNumber(stats.novosRegistros) },
      { label: 'Removidos', value: formatNumber(stats.removidos) },
      { label: 'Atribuídos', value: formatNumber(stats.atribuidos) },
      { label: 'Desocupados', value: formatNumber(stats.desocupados) },
      { label: 'Divergentes', value: formatNumber(stats.divergentes), accent: stats.divergentes > 0 },
    ],
    7
  );

  drawPdfVerticalBarChart(doc, {
    x: 12,
    y: afterKpis + 1,
    w: 128,
    h: 64,
    title: 'Classificação das Movimentações',
    data: [
      { label: 'Mantidos', value: stats.mantidos, color: PDF_COLORS.graphite },
      { label: 'Transfer.', value: stats.transferidos, color: PDF_COLORS.red },
      { label: 'Novos', value: stats.novosRegistros, color: PDF_COLORS.teal },
      { label: 'Removidos', value: stats.removidos, color: PDF_COLORS.slate },
      { label: 'Atribuídos', value: stats.atribuidos, color: PDF_COLORS.blue },
      { label: 'Desocup.', value: stats.desocupados, color: PDF_COLORS.amber },
      { label: 'Diverg.', value: stats.divergentes, color: PDF_COLORS.redDark },
    ],
    showPct: false,
  });

  const heatRows = matrix.origins.slice(0, 10);
  const heatCols = matrix.destinations.slice(0, 10);
  const heatVals = heatRows.map((o) => heatCols.map((d) => matrix.cells[o]?.[d]?.length ?? 0));

  drawPdfMatrixHeatmap(doc, {
    x: 144,
    y: afterKpis + 1,
    w: 141,
    h: 64,
    title: 'Matriz de Transferências (Origem × Destino)',
    subtitle: `${formatNumber(matrix.grandTotal)} transferências entre executivos distintos`,
    rowLabels: heatRows,
    colLabels: heatCols,
    values: heatVals,
  });

  // Top flows + tracking table on next page
  doc.addPage('a4', 'landscape');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('Principais Fluxos de Transferência (Origem → Destino)', 12, 20);

  autoTable(doc, {
    startY: 23,
    head: [['Executivo de origem', 'Executivo de destino', 'Qtd. imóveis transferidos']],
    body:
      matrix.pairs.length > 0
        ? matrix.pairs.slice(0, 30).map((p) => [p.fromExecutive, p.toExecutive, formatNumber(p.count)])
        : [['Nenhuma transferência entre executivos distintos identificada', '—', '0']],
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.red, textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 6.8 },
    columnStyles: { 2: { halign: 'right' } },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });

  const trackStartY = getLastY(doc, 60) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('Rastreamento Consolidado por Executivo', 12, trackStartY);

  autoTable(doc, {
    startY: trackStartY + 3,
    head: [[
      'Executivo',
      'Recebidos total',
      'De transf.',
      'Atribuídos',
      'Novos',
      'Entregues total',
      'Por transf.',
      'Desocup.',
      'Remov.',
      'Mantidos',
      'Diverg.',
    ]],
    body: executivesList.map((name) => {
      const t = trackingByExecutive[name];
      return [
        t.executive,
        formatNumber(t.recebidosTotal),
        formatNumber(t.recebidosDeTransferencia),
        formatNumber(t.recebidosAtribuidos),
        formatNumber(t.recebidosNovos),
        formatNumber(t.entreguesTotal),
        formatNumber(t.entreguesPorTransferencia),
        formatNumber(t.entreguesDesocupados),
        formatNumber(t.entreguesRemovidos),
        formatNumber(t.mantidos),
        formatNumber(t.divergentes),
      ];
    }),
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 6.6 },
    bodyStyles: { fontSize: 6.3, cellPadding: 1.5 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection08Comparison(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { comparison, baseBatch, targetBatch, baseRecords, targetRecords } = input;
  const startY = startSection(
    doc,
    toc,
    '08',
    'Comparativo Mensal',
    'Variação líquida de registros, imóveis únicos, cidades, carteiras e executivos entre os períodos selecionados.',
    'landscape'
  );

  if (!comparison || !baseBatch || !targetBatch) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(
      'Comparativo mensal indisponível: importe e selecione dois períodos distintos para visualizar os deltas mensais.',
      12,
      startY + 12
    );
    return;
  }

  const baseUniq = new Set(baseRecords.map((r) => r.codigoKey).filter(Boolean)).size;
  const targUniq = new Set(targetRecords.map((r) => r.codigoKey).filter(Boolean)).size;
  const baseCities = new Set(baseRecords.map((r) => r.cidade).filter(Boolean)).size;
  const targCities = new Set(targetRecords.map((r) => r.cidade).filter(Boolean)).size;
  const baseExecs = new Set(baseRecords.filter((r) => !r.isUnassigned).map((r) => r.executivo)).size;
  const targExecs = new Set(targetRecords.filter((r) => !r.isUnassigned).map((r) => r.executivo)).size;
  const basePorts = new Set(baseRecords.map((r) => r.carteira).filter(Boolean)).size;
  const targPorts = new Set(targetRecords.map((r) => r.carteira).filter(Boolean)).size;

  drawPdfGroupedBarChart(doc, {
    x: 12,
    y: startY,
    w: 145,
    h: 66,
    title: `Evolução de Volume: ${baseBatch.periodLabel} × ${targetBatch.periodLabel}`,
    seriesNames: [baseBatch.periodLabel, targetBatch.periodLabel],
    seriesColors: [PDF_COLORS.slate, PDF_COLORS.red],
    data: [
      { label: 'Registros', series: [baseRecords.length, targetRecords.length] },
      { label: 'Imóveis únicos', series: [baseUniq, targUniq] },
      { label: 'Cidades', series: [baseCities, targCities] },
      { label: 'Executivos', series: [baseExecs, targExecs] },
      { label: 'Carteiras', series: [basePorts, targPorts] },
    ],
  });

  drawPdfVerticalBarChart(doc, {
    x: 161,
    y: startY,
    w: 124,
    h: 66,
    title: 'Eventos do Cruzamento Mensal',
    data: [
      { label: 'Mantidos', value: comparison.counts.mantidos, color: PDF_COLORS.graphite },
      { label: 'Transfer.', value: comparison.counts.transferidos, color: PDF_COLORS.red },
      { label: 'Novos', value: comparison.counts.novos, color: PDF_COLORS.teal },
      { label: 'Remov.', value: comparison.counts.removidos, color: PDF_COLORS.slate },
      { label: 'Vagos', value: comparison.counts.vagos, color: PDF_COLORS.amber },
      { label: 'Diverg.', value: comparison.counts.divergentes, color: PDF_COLORS.redDark },
    ],
  });

  const metricRows = [
    ['Total de registros', baseRecords.length, targetRecords.length],
    ['Imóveis únicos (código)', baseUniq, targUniq],
    ['Cidades atendidas', baseCities, targCities],
    ['Executivos atribuídos', baseExecs, targExecs],
    ['Carteiras distintas', basePorts, targPorts],
    ['Registros sem responsável', baseRecords.filter((r) => r.isUnassigned).length, targetRecords.filter((r) => r.isUnassigned).length],
    ['Registros com divergência', baseRecords.filter((r) => r.hasDivergence).length, targetRecords.filter((r) => r.hasDivergence).length],
  ].map(([label, b, t]) => {
    const bv = b as number;
    const tv = t as number;
    const delta = tv - bv;
    const pct = bv > 0 ? `${delta >= 0 ? '+' : ''}${formatPercent((delta / bv) * 100)}` : '—';
    return [label as string, formatNumber(bv), formatNumber(tv), `${delta >= 0 ? '+' : ''}${formatNumber(delta)}`, pct];
  });

  autoTable(doc, {
    startY: startY + 71,
    head: [['Indicador', baseBatch.periodLabel, targetBatch.periodLabel, 'Variação (Abs.)', 'Variação (%)']],
    body: metricRows,
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 7.4 },
    bodyStyles: { fontSize: 7.2 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection09Audit(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { auditEvents } = input;
  const startY = startSection(
    doc,
    toc,
    '09',
    'Auditoria de Movimentações',
    'Trilha de eventos, severidade, divergências cadastrais, duplicidades e ocorrências de qualidade de dados.',
    'landscape'
  );

  const bySeverity = ['alta', 'media', 'baixa', 'info'].map((sev) => ({
    label: sev.toUpperCase(),
    value: auditEvents.filter((e) => e.severity === sev).length,
    color:
      sev === 'alta'
        ? PDF_COLORS.red
        : sev === 'media'
        ? PDF_COLORS.amber
        : sev === 'baixa'
        ? PDF_COLORS.blue
        : PDF_COLORS.slate,
  }));

  const byTypeMap = new Map<string, number>();
  for (const e of auditEvents) {
    byTypeMap.set(e.type, (byTypeMap.get(e.type) ?? 0) + 1);
  }
  const byType = Array.from(byTypeMap.entries())
    .map(([label, value]) => ({ label: label.replace(/_/g, ' ').toUpperCase(), value }))
    .sort((a, b) => b.value - a.value);

  drawPdfDonutChart(doc, {
    x: 12,
    y: startY,
    w: 118,
    h: 58,
    title: 'Eventos por Severidade',
    centerLabel: 'Eventos',
    data: bySeverity,
  });

  drawPdfHorizontalBarChart(doc, {
    x: 134,
    y: startY,
    w: 151,
    h: 58,
    title: 'Distribuição por Tipo de Evento',
    data: byType.slice(0, 8),
    defaultColor: PDF_COLORS.graphite,
    showPct: true,
  });

  const summarySlice = auditEvents.slice(0, 40);
  autoTable(doc, {
    startY: startY + 63,
    head: [['Severidade', 'Tipo', 'Código imóvel', 'Descrição', 'Período', 'Origem']],
    body:
      summarySlice.length > 0
        ? summarySlice.map((e) => [
            e.severity.toUpperCase(),
            e.type.replace(/_/g, ' '),
            e.codigoImovel || '—',
            e.descricao,
            e.periodLabel,
            e.origem,
          ])
        : [['—', '—', '—', 'Nenhum evento de auditoria registrado.', '—', '—']],
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 6.8 },
    bodyStyles: { fontSize: 6.3, cellPadding: 1.4 },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection10Performance(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { performance } = input;
  const startY = startSection(
    doc,
    toc,
    '10',
    'Performance Comercial',
    'Gráficos combinados (colunas + linha % amarela), fórmula documentada e matriz de performance.',
    'landscape'
  );

  if (!performance) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(
      'Nenhuma métrica comercial disponível na base atual. Importe planilhas com campos comerciais para habilitar esta seção.',
      12,
      startY + 12
    );
    return;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(`Fórmula aplicada: ${performance.formulaDescription}`, 12, startY + 1);

  const afterKpis = drawKpiStrip(
    doc,
    startY + 4,
    [
      { label: 'Registros', value: formatNumber(performance.totals.recordsCount) },
      { label: 'Total condomínios', value: formatNumber(performance.totals.totalCondominios), accent: true },
      {
        label: 'Cond. c/ venda',
        value: performance.hasCondominiosVendaMetric
          ? formatNumber(performance.totals.condominiosComVenda)
          : 'Não mapeado',
      },
      {
        label: 'Qtd. vendas',
        value: performance.hasQtdVendasMetric ? formatNumber(performance.totals.qtdVendas) : 'Não mapeado',
      },
      {
        label: 'Conversão (%)',
        value:
          performance.totals.conversaoPct !== null
            ? formatPercent(performance.totals.conversaoPct)
            : 'N/A',
      },
    ],
    5
  );

  const coords = [...performance.byCoordinator].sort(
    (a, b) => (b.conversaoPct ?? b.totalCondominios) - (a.conversaoPct ?? a.totalCondominios)
  );
  const execs = [...performance.byExecutive].sort(
    (a, b) => (b.conversaoPct ?? b.totalCondominios) - (a.conversaoPct ?? a.totalCondominios)
  );

  drawPdfComboChart(doc, {
    x: 12,
    y: afterKpis + 1,
    w: 134,
    h: 68,
    title: 'Visão por Coordenador (Top 10)',
    barALabel: 'Total Cond.',
    barBLabel: 'Cond. c/ Venda',
    lineLabel: 'Conversão (%)',
    data: coords.slice(0, 10).map((c) => ({
      label: c.coordenador,
      barA: c.totalCondominios,
      barB: c.condominiosComVenda,
      linePct: c.conversaoPct,
    })),
  });

  drawPdfComboChart(doc, {
    x: 151,
    y: afterKpis + 1,
    w: 134,
    h: 68,
    title: 'Visão por Executivo (Top 10)',
    barALabel: 'Total Cond.',
    barBLabel: 'Cond. c/ Venda',
    lineLabel: 'Conversão (%)',
    data: execs.slice(0, 10).map((e) => ({
      label: e.executivo,
      barA: e.totalCondominios,
      barB: e.condominiosComVenda,
      linePct: e.conversaoPct,
    })),
  });

  // Matrix table on next page
  doc.addPage('a4', 'landscape');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(
    `Matriz de Performance Comercial (${formatNumber(performance.matrixRows.length)} linhas)`,
    12,
    20
  );

  const extraCols = performance.config.extraMetricCols.slice(0, 3);
  autoTable(doc, {
    startY: 23,
    head: [[
      'Coordenador',
      'Executivo',
      'Carteira',
      'Total cond.',
      'Cond. c/ venda',
      'Qtd. vendas',
      ...extraCols,
      'Conversão (%)',
    ]],
    body: performance.matrixRows.map((m) => [
      m.coordenador,
      m.executivo,
      m.carteira,
      formatNumber(m.totalCondominios),
      performance.hasCondominiosVendaMetric ? formatNumber(m.condominiosComVenda) : '—',
      performance.hasQtdVendasMetric ? formatNumber(m.qtdVendas) : '—',
      ...extraCols.map((c) => formatNumber(m.extraMetrics[c] ?? 0)),
      m.conversaoPct !== null ? formatPercent(m.conversaoPct) : '—',
    ]),
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 6.7 },
    bodyStyles: { fontSize: 6.3, cellPadding: 1.5 },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection11Mdu(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { mdu } = input;
  const startY = startSection(
    doc,
    toc,
    '11',
    'MDU — Inteligência e Auditoria de Vendas',
    'Integridade das 9 abas, indicadores MDU, separação entre Venda Bruta e Instalação e regras de auditoria.',
    'landscape'
  );

  if (!mdu) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(
      'Nenhuma base MDU (Dashboard_MDU (6).xlsx) identificada na sessão atual. Importe o arquivo para habilitar as seções MDU e Análise de Vendas.',
      12,
      startY + 12,
      { maxWidth: 260 }
    );
    return;
  }

  const mk = mdu.kpis;
  const afterKpis = drawKpiStrip(
    doc,
    startY,
    [
      { label: 'Total imóveis', value: formatNumber(mk.totalImoveis) },
      { label: 'Condomínios', value: formatNumber(mk.totalCondominios) },
      { label: 'Contratos únicos', value: formatNumber(mk.totalContratos) },
      { label: 'Vendas Brutas', value: formatNumber(mk.vendasBrutas), accent: true },
      { label: 'Instalações', value: formatNumber(mk.instalacoes) },
      { label: 'Vendas Premium', value: formatNumber(mk.vendasPremium) },
      { label: 'Outros canais', value: formatNumber(mk.vendasOutrosCanais) },
      { label: 'Exec. vendedores', value: formatNumber(mk.executivosVendedores) },
      { label: 'Coordenadores', value: formatNumber(mk.coordenadores) },
      { label: 'Cond. c/ venda', value: formatNumber(mk.condominiosComVendas) },
      { label: 'Cond. s/ venda', value: formatNumber(mk.condominiosSemVendas) },
      { label: 'Divergências atrib.', value: formatNumber(mk.divergenciasAtribuicao), accent: mk.divergenciasAtribuicao > 0 },
    ],
    6
  );

  // 9-sheet integrity table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(`Verificação das Abas do Arquivo: ${mdu.fileName} (Carteira ref.: ${mdu.portfolioSourceLabel})`, 12, afterKpis + 1);

  autoTable(doc, {
    startY: afterKpis + 3.5,
    head: [['Aba esperada', 'Aba localizada', 'Status', 'Linhas', 'Colunas']],
    body: mdu.sheetStatuses.map((s) => [
      s.expectedName,
      s.matchedName || '—',
      s.found ? 'LOCALIZADA' : 'AUSENTE',
      formatNumber(s.rowCount),
      formatNumber(s.columnCount),
    ]),
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 6.8 },
    bodyStyles: { fontSize: 6.5, cellPadding: 1.4 },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' } },
    margin: { left: 12, right: 12 },
  });

  const rulesY = getLastY(doc, afterKpis + 55) + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('Regras de Integridade e Cálculo:', 12, rulesY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...PDF_COLORS.gray);
  mdu.calculationRules.slice(0, 6).forEach((r, i) => {
    doc.text(`• ${r}`, 12, rulesY + 3.8 + i * 3.4, { maxWidth: 270 });
  });
}

function renderSection12SalesAnalysis(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { mdu } = input;
  const startY = startSection(
    doc,
    toc,
    '12',
    'Análise de Vendas',
    'Gráficos dinâmicos MDU por coordenador, executivo, cidade, canal, condomínio, evolução diária e Bruta × Instalação.',
    'landscape'
  );

  if (!mdu) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(
      'Análise de vendas aguardando importação da base MDU (Dashboard_MDU (6).xlsx).',
      12,
      startY + 12
    );
    return;
  }

  // Page 1 of Sales Analysis: 4 charts
  drawPdfGroupedBarChart(doc, {
    x: 12,
    y: startY,
    w: 134,
    h: 64,
    title: 'Vendas por Coordenador (Bruta × Instalação)',
    seriesNames: ['Venda Bruta', 'Instalação'],
    seriesColors: [PDF_COLORS.red, PDF_COLORS.graphite],
    data: mdu.byCoordinator.slice(0, 8).map((c) => ({
      label: c.name,
      series: [c.vendasBrutas, c.instalacoes],
    })),
  });

  drawPdfHorizontalBarChart(doc, {
    x: 150,
    y: startY,
    w: 135,
    h: 64,
    title: 'Top 10 Executivos (Vendas Brutas)',
    data: mdu.byExecutive.slice(0, 10).map((e) => ({ label: e.name, value: e.vendasBrutas })),
    defaultColor: PDF_COLORS.red,
    showPct: true,
  });

  drawPdfVerticalBarChart(doc, {
    x: 12,
    y: startY + 68,
    w: 134,
    h: 60,
    title: 'Vendas Brutas por Cidade (Top 10)',
    data: mdu.byCity.slice(0, 10).map((c) => ({ label: c.name, value: c.vendasBrutas })),
    defaultColor: PDF_COLORS.graphite,
    showPct: false,
  });

  drawPdfDonutChart(doc, {
    x: 150,
    y: startY + 68,
    w: 135,
    h: 60,
    title: 'Vendas por Canal',
    centerLabel: 'Brutas',
    data: mdu.byChannel.slice(0, 7).map((c, i) => ({
      label: c.name,
      value: c.vendasBrutas || c.registros,
      color: PDF_PALETTE[i % PDF_PALETTE.length],
    })),
  });

  // Page 2 of Sales Analysis: Daily evolution + Top Condos + Ranking Table
  doc.addPage('a4', 'landscape');
  drawPdfLineChart(doc, {
    x: 12,
    y: 18,
    w: 155,
    h: 62,
    title: 'Evolução Diária (Venda Bruta × Instalação)',
    labels: mdu.dailyEvolution.map((d) => d.label),
    series: [
      {
        name: 'Venda Bruta',
        color: PDF_COLORS.red,
        values: mdu.dailyEvolution.map((d) => d.vendasBrutas),
      },
      {
        name: 'Instalação',
        color: PDF_COLORS.graphite,
        values: mdu.dailyEvolution.map((d) => d.instalacoes),
      },
    ],
  });

  drawPdfHorizontalBarChart(doc, {
    x: 171,
    y: 18,
    w: 114,
    h: 62,
    title: 'Top 8 Condomínios com Vendas',
    data: mdu.byCondo.slice(0, 8).map((c) => ({ label: c.name, value: c.vendasBrutas })),
    defaultColor: PDF_COLORS.teal,
    showPct: false,
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('Ranking Completo de Executivos MDU', 12, 86);

  autoTable(doc, {
    startY: 89,
    head: [['Pos.', 'Executivo / Login', 'Vendas Brutas', 'Instalações', 'Contratos', 'Condomínios', 'Premium', 'Conflitos', 'Conv. (%)']],
    body: mdu.byExecutive.map((e, idx) => [
      `${idx + 1}º`,
      e.name,
      formatNumber(e.vendasBrutas),
      formatNumber(e.instalacoes),
      formatNumber(e.contratosUnicos),
      formatNumber(e.condominiosUnicos),
      formatNumber(e.vendasPremium),
      formatNumber(e.conflitos),
      e.conversaoPct !== null ? formatPercent(e.conversaoPct) : '—',
    ]),
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.red, textColor: 255, fontSize: 6.8 },
    bodyStyles: { fontSize: 6.3, cellPadding: 1.4 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });
}

function renderSection13Divergences(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  const { kpis, records, mdu, movementCenter } = input;
  const startY = startSection(
    doc,
    toc,
    '13',
    'Divergências e Alertas',
    'Consolidação neutra de inconsistências cadastrais, duplicidades, ausências e apontamentos de confronto.',
    'landscape'
  );

  const summaryRows: Array<[string, string, string]> = [
    ['Base territorial', 'Divergências cadastrais', formatNumber(kpis.divergencias)],
    ['Base territorial', 'Registros sem responsável', formatNumber(kpis.semResponsavel)],
    ['Base territorial', 'Chaves de imóvel ausentes', formatNumber(records.filter((r) => r.hasMissingCode).length)],
    ['Base territorial', 'Chaves duplicadas na mesma base', formatNumber(kpis.duplicidades)],
    ['Geolocalização', 'Registros sem coordenadas', formatNumber(kpis.semCoordenadas)],
  ];
  if (movementCenter) {
    summaryRows.push(
      ['Movimentações', 'Imóveis classificados como DIVERGENTE', formatNumber(movementCenter.stats.divergentes)],
      ['Movimentações', 'Mudança de endereço com mesmo código', formatNumber(movementCenter.stats.comMudancaEnderecoMesmoCodigo)]
    );
  }
  if (mdu) {
    summaryRows.push(
      ['MDU — Confronto', 'Vendas fora da carteira', formatNumber(mdu.kpis.vendasForaCarteira)],
      ['MDU — Confronto', 'Condomínios vagos com venda', formatNumber(mdu.kpis.imoveisVagosConflito)],
      ['MDU — Confronto', 'Logins não identificados', formatNumber(mdu.kpis.loginsNaoIdentificados)],
      ['MDU — Diagnóstico', 'Duplicidades exatas de linha', formatNumber(mdu.kpis.duplicidadesExatas)],
      ['MDU — Diagnóstico', 'Contratos com múltiplos produtos', formatNumber(mdu.kpis.contratosMultiProdutos)]
    );
  }

  autoTable(doc, {
    startY,
    head: [['Origem', 'Tipo de alerta / verificação', 'Quantidade']],
    body: summaryRows,
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7.3 },
    columnStyles: { 2: { halign: 'right', fontStyle: 'bold' } },
    margin: { left: 12, right: 12 },
  });

  if (mdu) {
    const chartY = getLastY(doc, startY + 70) + 6;
    drawPdfHorizontalBarChart(doc, {
      x: 12,
      y: chartY,
      w: 273,
      h: 58,
      title: 'MDU — Distribuição por Status de Confronto',
      subtitle:
        'Nota neutra: venda por profissional distinto do responsável cadastrado representa apontamento para conferência, não irregularidade comprovada.',
      data: MDU_STATUS_LIST.map((st, idx) => ({
        label: st,
        value: mdu.kpis.statusCounts[st] ?? 0,
        color: st === 'VENDA REGULAR' ? PDF_COLORS.emerald : PDF_PALETTE[idx % PDF_PALETTE.length],
      })),
      showPct: true,
    });
  }
}

function renderSection14Conclusions(doc: jsPDF, toc: TocEntry[], input: ExecutivePdfInput) {
  let y = startSection(
    doc,
    toc,
    '14',
    'Conclusões Gerenciais',
    'Interpretação automática derivada exclusivamente dos dados reais carregados nesta sessão.',
    'portrait'
  );

  const blocks = buildFactualConclusions(input);
  const { w, h } = getPageSize(doc);

  blocks.forEach((block) => {
    const estimatedH = 11 + block.bullets.length * 6.8;
    if (y + estimatedH > h - 18) {
      doc.addPage('a4', 'portrait');
      y = 20;
    }

    doc.setFillColor(...PDF_COLORS.red);
    doc.rect(12, y, 2.2, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(block.heading, 17, y + 4);
    y += 8.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_COLORS.charcoal);

    block.bullets.forEach((bullet) => {
      const lines = doc.splitTextToSize(`•  ${bullet}`, w - 32);
      if (y + lines.length * 4.2 > h - 18) {
        doc.addPage('a4', 'portrait');
        y = 20;
      }
      doc.text(lines, 16, y);
      y += lines.length * 4.2 + 1.8;
    });
    y += 4;
  });

  // Governance note box
  if (y + 20 > h - 18) {
    doc.addPage('a4', 'portrait');
    y = 20;
  }
  doc.setFillColor(...PDF_COLORS.bg);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.roundedRect(12, y + 2, w - 24, 18, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text('Critério de Integridade Analítica', 16, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PDF_COLORS.gray);
  doc.text(
    'Todas as conclusões acima reproduzem fatos numéricos calculados sobre as bases importadas e filtros selecionados. Nenhuma causa, justificativa comercial ou projeção foi inferida ou inventada.',
    16,
    y + 12.5,
    { maxWidth: w - 32 }
  );
}

async function renderSection15Appendices(
  doc: jsPDF,
  toc: TocEntry[],
  input: ExecutivePdfInput,
  onProgress?: (pct: number, stage: string) => void
) {
  const { records, movementCenter, auditEvents, mdu, includeFullAppendices } = input;
  const startY = startSection(
    doc,
    toc,
    '15',
    'Anexos e Tabelas Detalhadas',
    includeFullAppendices
      ? 'Registros integrais das bases carregadas (100% dos dados, sem corte), com cabeçalho repetido e origem preservada.'
      : 'Modo resumido selecionado — ative "Incluir anexos completos" para listar 100% dos registros.',
    'landscape'
  );

  if (!includeFullAppendices) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(
      'Os anexos analíticos completos foram desabilitados na configuração deste relatório. Marque a opção "Incluir anexos com todos os registros" para imprimir integralmente todas as linhas.',
      12,
      startY + 12,
      { maxWidth: 260 }
    );
    return;
  }

  let curY = startY;

  // Appendix A: Base Ativa Completa
  onProgress?.(72, `Gerando Anexo A — Base Ativa (${formatNumber(records.length)} registros)...`);
  await yieldTick();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...PDF_COLORS.graphite);
  doc.text(`Anexo A — Registros Completos da Base Ativa (${formatNumber(records.length)} registros)`, 12, curY + 2);

  autoTable(doc, {
    startY: curY + 5,
    head: [['Código', 'Endereço completo', 'Cidade / UF', 'CEP', 'Executivo', 'Coordenador', 'Carteira', 'Status', 'Lat/Lng', 'Origem (Aba/Linha)']],
    body: records.map((r) => [
      r.codigoImovel || '—',
      r.enderecoCompleto || '—',
      [r.cidade, r.uf].filter(Boolean).join('/') || '—',
      r.cep || '—',
      r.executivo || 'Sem resp.',
      r.coordenador || '—',
      r.carteira || '—',
      r.isVacant ? 'Vago' : r.hasDivergence ? 'Diverg.' : r.status || '—',
      r.hasCoordinates ? `${r.latitude?.toFixed(4)}, ${r.longitude?.toFixed(4)}` : '—',
      `${r.sheetName} · L${r.rawRowNumber}`,
    ]),
    showHead: 'everyPage',
    theme: 'striped',
    headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 5.8, cellPadding: 1.2 },
    bodyStyles: { fontSize: 5.5, cellPadding: 1.1 },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 52 },
      2: { cellWidth: 24 },
      3: { cellWidth: 18 },
      4: { cellWidth: 32 },
      5: { cellWidth: 26 },
      6: { cellWidth: 24 },
      7: { cellWidth: 16 },
      8: { cellWidth: 26 },
      9: { cellWidth: 35 },
    },
    margin: { left: 12, right: 12, top: 18, bottom: 16 },
  });

  // Appendix B: All Movement rows
  if (movementCenter && movementCenter.rows.length > 0) {
    onProgress?.(80, `Gerando Anexo B — Movimentações (${formatNumber(movementCenter.rows.length)} linhas)...`);
    await yieldTick();
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(
      `Anexo B — Movimentações Completas (${movementCenter.equivalence.basePeriodLabel} → ${movementCenter.equivalence.targetPeriodLabel} · ${formatNumber(movementCenter.rows.length)} registros)`,
      12,
      20
    );

    autoTable(doc, {
      startY: 23,
      head: [['Código', 'Endereço', 'Cidade / CEP', 'Exec. anterior', 'Cart. ant.', 'Exec. atual', 'Cart. atual', 'Classificação', 'Períodos']],
      body: movementCenter.rows.map((r) => [
        r.codigoImovel || '—',
        r.enderecoCompleto || '—',
        [r.cidade, r.cep].filter(Boolean).join(' / ') || '—',
        r.executivoAnterior || '—',
        r.carteiraAnterior || '—',
        r.executivoAtual || '—',
        r.carteiraAtual || '—',
        r.classification,
        `${r.periodoAnterior} → ${r.periodoAtual}`,
      ]),
      showHead: 'everyPage',
      theme: 'striped',
      headStyles: { fillColor: PDF_COLORS.red, textColor: 255, fontSize: 5.8, cellPadding: 1.2 },
      bodyStyles: { fontSize: 5.5, cellPadding: 1.1 },
      margin: { left: 12, right: 12, top: 18, bottom: 16 },
    });
  }

  // Appendix C: Audit Events
  if (auditEvents.length > 0) {
    onProgress?.(86, `Gerando Anexo C — Eventos de Auditoria (${formatNumber(auditEvents.length)} eventos)...`);
    await yieldTick();
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(`Anexo C — Eventos Completos de Auditoria (${formatNumber(auditEvents.length)} eventos)`, 12, 20);

    autoTable(doc, {
      startY: 23,
      head: [['Severidade', 'Tipo', 'Código', 'Descrição', 'Período', 'Valor ant.', 'Valor atual', 'Origem']],
      body: auditEvents.map((e) => [
        e.severity.toUpperCase(),
        e.type,
        e.codigoImovel || '—',
        e.descricao,
        e.periodLabel,
        e.valorAnterior || '—',
        e.valorAtual || '—',
        e.origem,
      ]),
      showHead: 'everyPage',
      theme: 'striped',
      headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 5.8, cellPadding: 1.2 },
      bodyStyles: { fontSize: 5.4, cellPadding: 1.05 },
      margin: { left: 12, right: 12, top: 18, bottom: 16 },
    });
  }

  // Appendix D: MDU Sales Audit (100% of records)
  if (mdu && mdu.sales.length > 0) {
    onProgress?.(91, `Gerando Anexo D — Auditoria de Vendas MDU (${formatNumber(mdu.sales.length)} linhas)...`);
    await yieldTick();
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(`Anexo D — Auditoria de Vendas MDU Completa (${formatNumber(mdu.sales.length)} registros)`, 12, 20);

    autoTable(doc, {
      startY: 23,
      head: [['CD_IMOVEL', 'Condomínio / Endereço', 'Resp. imóvel', 'Login', 'Vendedor ident.', 'Contrato', 'Data', 'Evento', 'Canal', 'Status', 'Origem']],
      body: mdu.sales.map((s) => [
        s.cdImovel || '—',
        s.condominioNome || s.endereco || '—',
        s.executivoResponsavel || 'Sem resp.',
        s.cdLoginVendedor || '—',
        s.vendedorIdentificado || 'Não ident.',
        s.nrContrato || '—',
        s.dtVendaDisplay || s.dtVendaRaw || '—',
        s.eventType,
        s.nmCanalVendaGrupo || '—',
        s.status,
        `${s.sourceSheet} L${s.sourceRow}`,
      ]),
      showHead: 'everyPage',
      theme: 'striped',
      headStyles: { fillColor: PDF_COLORS.red, textColor: 255, fontSize: 5.6, cellPadding: 1.1 },
      bodyStyles: { fontSize: 5.2, cellPadding: 1.0 },
      margin: { left: 12, right: 12, top: 18, bottom: 16 },
    });
  }

  // Appendix E: MDU Conflicts (100% of records)
  if (mdu && mdu.conflicts.length > 0) {
    onProgress?.(95, `Gerando Anexo E — Central de Conflitos MDU (${formatNumber(mdu.conflicts.length)} linhas)...`);
    await yieldTick();
    doc.addPage('a4', 'landscape');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.graphite);
    doc.text(`Anexo E — Central de Conflitos MDU Completa (${formatNumber(mdu.conflicts.length)} ocorrências)`, 12, 20);

    autoTable(doc, {
      startY: 23,
      head: [['Condomínio', 'CD_IMOVEL', 'Responsável', 'Vendedor', 'Login', 'Contrato', 'Data', 'Canal', 'Status']],
      body: mdu.conflicts.map((r) => [
        r.condominioNome || r.endereco || '—',
        r.cdImovel || '—',
        r.executivoResponsavel || 'Sem resp.',
        r.vendedorIdentificado || 'Não ident.',
        r.cdLoginVendedor || '—',
        r.nrContrato || '—',
        r.dtVendaDisplay || '—',
        r.nmCanalVendaGrupo || '—',
        r.status,
      ]),
      showHead: 'everyPage',
      theme: 'striped',
      headStyles: { fillColor: PDF_COLORS.graphite, textColor: 255, fontSize: 5.8, cellPadding: 1.2 },
      bodyStyles: { fontSize: 5.5, cellPadding: 1.1 },
      margin: { left: 12, right: 12, top: 18, bottom: 16 },
    });
  }
}

/** Stamp running headers & footers across every page (except cover) */
function stampRunningChrome(doc: jsPDF, reportTitle: string, generatedAt: string) {
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    const { w, h } = getPageSize(doc);

    // Subtle top red line + running header
    doc.setFillColor(...PDF_COLORS.red);
    doc.rect(0, 0, w, 2.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text('CLARO TERRITORY INTELLIGENCE', 12, 8);
    doc.setFont('helvetica', 'normal');
    doc.text(reportTitle, w - 12, 8, { align: 'right' });
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.2);
    doc.line(12, 10, w - 12, 10);

    // Footer
    doc.line(12, h - 10.5, w - 12, h - 10.5);
    doc.setFontSize(6.2);
    doc.setTextColor(...PDF_COLORS.gray);
    doc.text(`Gerado em ${generatedAt} · Dados reais sem estimativas`, 12, h - 6);
    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${p} de ${totalPages}`, w - 12, h - 6, { align: 'right' });
  }
}

// ============================================================
// MAIN PUBLIC ENTRY POINT
// ============================================================

export async function generateExecutiveReportPdf(
  input: ExecutivePdfInput
): Promise<{ fileName: string; pageCount: number; doc?: jsPDF }> {
  const onProgress = input.onProgress;
  const effectiveType = resolveEffectiveReportType(input.reportType, input.activeModule);
  const catalogItem = EXECUTIVE_REPORT_CATALOG.find((c) => c.id === effectiveType) ?? EXECUTIVE_REPORT_CATALOG[0];

  const reportTitle =
    input.reportType === 'tela_atual'
      ? `Relatório Gerencial — ${MODULE_LABELS[input.activeModule]}`
      : catalogItem.label;
  const scopeLabel =
    input.scope === 'completa' ? 'Base Importada Completa' : 'Filtros Atualmente Aplicados';
  const periodLabel = input.comparison
    ? `${input.comparison.basePeriodLabel} → ${input.comparison.targetPeriodLabel}`
    : input.activeBatch?.periodLabel ?? 'Sem período selecionado';
  const generatedAt = formatDateTime(new Date().toISOString());

  onProgress?.(4, 'Criando capa institucional e estrutura do documento...');
  await yieldTick();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawCoverPage(doc, reportTitle, catalogItem.description, periodLabel, scopeLabel, generatedAt, input);

  const tocPage = drawTocShell(doc, reportTitle);
  const toc: TocEntry[] = [];

  if (effectiveType === 'completo') {
    onProgress?.(10, 'Gerando 01. Dashboard Executivo...');
    await yieldTick();
    renderSection01Dashboard(doc, toc, input);

    onProgress?.(16, 'Gerando 02. Inteligência Territorial...');
    await yieldTick();
    renderSection02Territorial(doc, toc, input);

    onProgress?.(22, 'Gerando 03. Mapeamento de Endereços...');
    await yieldTick();
    renderSection03Map(doc, toc, input);

    onProgress?.(28, 'Gerando 04. Gestão de Carteiras...');
    await yieldTick();
    renderSection04Portfolios(doc, toc, input);

    onProgress?.(34, 'Gerando 05. Análise de Executivos...');
    await yieldTick();
    renderSection05Executives(doc, toc, input);

    onProgress?.(40, 'Gerando 06. Distribuição de Imóveis...');
    await yieldTick();
    renderSection06Properties(doc, toc, input);

    onProgress?.(46, 'Gerando 07. Central de Movimentação...');
    await yieldTick();
    renderSection07Movements(doc, toc, input);

    onProgress?.(51, 'Gerando 08. Comparativo Mensal...');
    await yieldTick();
    renderSection08Comparison(doc, toc, input);

    onProgress?.(55, 'Gerando 09. Auditoria de Movimentações...');
    await yieldTick();
    renderSection09Audit(doc, toc, input);

    onProgress?.(59, 'Gerando 10. Performance Comercial...');
    await yieldTick();
    renderSection10Performance(doc, toc, input);

    onProgress?.(63, 'Gerando 11. MDU...');
    await yieldTick();
    renderSection11Mdu(doc, toc, input);

    onProgress?.(66, 'Gerando 12. Análise de Vendas...');
    await yieldTick();
    renderSection12SalesAnalysis(doc, toc, input);

    onProgress?.(68, 'Gerando 13. Divergências e Alertas...');
    await yieldTick();
    renderSection13Divergences(doc, toc, input);

    onProgress?.(70, 'Gerando 14. Conclusões Gerenciais...');
    await yieldTick();
    renderSection14Conclusions(doc, toc, input);

    await renderSection15Appendices(doc, toc, input, onProgress);
  } else if (effectiveType === 'territorial') {
    renderSection02Territorial(doc, toc, input);
    renderSection03Map(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
    if (input.includeFullAppendices) {
      await renderSection15Appendices(doc, toc, { ...input, movementCenter: null, mdu: null }, onProgress);
    }
  } else if (effectiveType === 'carteiras') {
    renderSection04Portfolios(doc, toc, input);
    renderSection06Properties(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
    if (input.includeFullAppendices) {
      await renderSection15Appendices(doc, toc, { ...input, movementCenter: null, mdu: null }, onProgress);
    }
  } else if (effectiveType === 'executivos') {
    renderSection05Executives(doc, toc, input);
    if (input.movementCenter) renderSection07Movements(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
  } else if (effectiveType === 'movimentacoes') {
    renderSection07Movements(doc, toc, input);
    renderSection13Divergences(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
    if (input.includeFullAppendices && input.movementCenter) {
      await renderSection15Appendices(
        doc,
        toc,
        { ...input, records: [], auditEvents: [], mdu: null },
        onProgress
      );
    }
  } else if (effectiveType === 'comparativo') {
    renderSection08Comparison(doc, toc, input);
    renderSection07Movements(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
  } else if (effectiveType === 'auditoria') {
    renderSection09Audit(doc, toc, input);
    renderSection13Divergences(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
    if (input.includeFullAppendices) {
      await renderSection15Appendices(
        doc,
        toc,
        { ...input, records: [], movementCenter: null, mdu: null },
        onProgress
      );
    }
  } else if (effectiveType === 'performance') {
    renderSection10Performance(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
  } else if (effectiveType === 'mdu') {
    renderSection11Mdu(doc, toc, input);
    renderSection12SalesAnalysis(doc, toc, input);
    renderSection13Divergences(doc, toc, input);
    renderSection14Conclusions(doc, toc, input);
    if (input.includeFullAppendices && input.mdu) {
      await renderSection15Appendices(
        doc,
        toc,
        { ...input, records: [], movementCenter: null, auditEvents: [] },
        onProgress
      );
    }
  }

  onProgress?.(98, 'Finalizando sumário, cabeçalhos e numeração de páginas...');
  await yieldTick();

  populateTocPage(doc, tocPage, toc);
  stampRunningChrome(doc, reportTitle, generatedAt);

  const fileName = `claro_${safeFilePart(catalogItem.shortLabel)}_${safeFilePart(periodLabel)}_${safeFilePart(scopeLabel)}.pdf`;
  const pageCount = doc.getNumberOfPages();

  if (!input.returnDoc) {
    doc.save(fileName);
  }

  onProgress?.(100, 'Relatório PDF gerado com sucesso.');
  return { fileName, pageCount, doc: input.returnDoc ? doc : undefined };
}
