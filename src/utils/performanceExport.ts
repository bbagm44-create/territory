import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  PerformanceComputationResult,
  PerformanceEntityRow,
} from '../engine/commercialPerformanceEngine';
import { downloadXlsx, formatNumber, formatPercent } from './formatters';

function drawVectorComboChart(
  doc: jsPDF,
  title: string,
  items: PerformanceEntityRow[],
  labelKey: 'coordenador' | 'executivo',
  x: number,
  y: number,
  width: number,
  height: number
): void {
  // Card frame
  doc.setDrawColor(229, 231, 235);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, width, height, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(32, 33, 36);
  doc.text(title, x + 4, y + 6);

  if (items.length === 0) {
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text('Sem dados para os filtros selecionados.', x + 4, y + height / 2);
    return;
  }

  const slice = items.slice(0, 10);
  const chartLeft = x + 10;
  const chartRight = x + width - 10;
  const chartTop = y + 14;
  const chartBottom = y + height - 16;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  const maxBar = Math.max(
    1,
    ...slice.map((s) => Math.max(s.totalCondominios, s.condominiosComVenda))
  );
  const maxPct = Math.max(
    10,
    ...slice.map((s) => s.conversaoPct ?? 0)
  );

  // Subtle horizontal gridlines
  doc.setDrawColor(243, 244, 246);
  doc.setLineWidth(0.2);
  for (let i = 0; i <= 3; i++) {
    const gy = chartBottom - (chartH * i) / 3;
    doc.line(chartLeft, gy, chartRight, gy);
  }

  const slotW = chartW / slice.length;
  const barW = Math.min(7, slotW * 0.3);
  const linePoints: Array<{ px: number; py: number; pct: number }> = [];

  for (let i = 0; i < slice.length; i++) {
    const item = slice[i];
    const center = chartLeft + slotW * i + slotW / 2;

    // Column 1: Total Condomínios (graphite)
    const hTotal = (item.totalCondominios / maxBar) * chartH;
    doc.setFillColor(32, 33, 36);
    doc.rect(center - barW - 0.5, chartBottom - hTotal, barW, hTotal, 'F');

    // Column 2: Condomínios com venda (Claro red)
    const hVenda = (item.condominiosComVenda / maxBar) * chartH;
    doc.setFillColor(230, 0, 0);
    doc.rect(center + 0.5, chartBottom - hVenda, barW, hVenda, 'F');

    // Label below bar
    const rawName = labelKey === 'coordenador' ? item.coordenador : item.executivo;
    const shortName = rawName.length > 12 ? `${rawName.slice(0, 12)}…` : rawName;
    doc.setFontSize(5.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(75, 85, 99);
    doc.text(shortName, center, chartBottom + 4, { align: 'center' });

    // Small count label above total bar
    doc.setFontSize(5);
    doc.setTextColor(32, 33, 36);
    doc.text(String(Math.round(item.totalCondominios)), center - barW / 2 - 0.5, chartBottom - hTotal - 1.2, {
      align: 'center',
    });

    if (item.conversaoPct !== null) {
      const py = chartBottom - (Math.min(item.conversaoPct, maxPct) / maxPct) * chartH;
      linePoints.push({ px: center, py, pct: item.conversaoPct });
    }
  }

  // Discrete yellow percentage line
  if (linePoints.length > 0) {
    doc.setDrawColor(202, 138, 4);
    doc.setLineWidth(0.7);
    for (let i = 0; i < linePoints.length - 1; i++) {
      doc.line(linePoints[i].px, linePoints[i].py, linePoints[i + 1].px, linePoints[i + 1].py);
    }
    for (const pt of linePoints) {
      doc.setFillColor(202, 138, 4);
      doc.circle(pt.px, pt.py, 1.1, 'F');
      doc.setFontSize(5.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(161, 98, 7);
      doc.text(`${pt.pct.toFixed(1)}%`, pt.px, pt.py - 2.2, { align: 'center' });
    }
  }

  // Mini legend at bottom
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.setFillColor(32, 33, 36);
  doc.rect(x + 4, y + height - 6, 3, 2.5, 'F');
  doc.setTextColor(55, 65, 81);
  doc.text('Total Condomínios', x + 8.5, y + height - 3.8);

  doc.setFillColor(230, 0, 0);
  doc.rect(x + 34, y + height - 6, 3, 2.5, 'F');
  doc.text('Condomínios c/ Venda', x + 38.5, y + height - 3.8);

  doc.setDrawColor(202, 138, 4);
  doc.setLineWidth(0.7);
  doc.line(x + 70, y + height - 4.8, x + 75, y + height - 4.8);
  doc.text('Conversão (%)', x + 76.5, y + height - 3.8);
}

export function exportPerformanceExcel(
  result: PerformanceComputationResult,
  periodLabel: string,
  filterSummary: string
): void {
  const { config, formulaDescription, totals, byCoordinator, byExecutive, matrixRows } = result;
  const extraCols = config.extraMetricCols;

  const summarySheet = [
    { Campo: 'Período analisado', Valor: periodLabel },
    { Campo: 'Filtros aplicados', Valor: filterSummary || 'Todos os registros' },
    { Campo: 'Fórmula de conversão', Valor: formulaDescription },
    { Campo: 'Total de registros filtrados', Valor: totals.recordsCount },
    { Campo: 'Total de condomínios', Valor: totals.totalCondominios },
    { Campo: 'Condomínios com venda', Valor: result.hasCondominiosVendaMetric ? totals.condominiosComVenda : 'Não mapeado' },
    { Campo: 'Quantidade de vendas', Valor: result.hasQtdVendasMetric ? totals.qtdVendas : 'Não mapeado' },
    {
      Campo: 'Conversão (%)',
      Valor: totals.conversaoPct !== null ? `${totals.conversaoPct.toFixed(2)}%` : 'N/A',
    },
    ...extraCols.map((c) => ({ Campo: `Extra: ${c}`, Valor: totals.extraMetrics[c] ?? 0 })),
  ];

  const coordRows = byCoordinator.map((c) => {
    const obj: Record<string, string | number> = {
      COORDENADOR: c.coordenador,
      TOTAL_CONDOMINIOS: c.totalCondominios,
      CONDOMINIOS_COM_VENDA: c.condominiosComVenda,
      QTD_VENDAS: config.qtdVendasCol ? c.qtdVendas : '—',
      CONVERSAO_PCT: c.conversaoPct !== null ? Number(c.conversaoPct.toFixed(2)) : '—',
    };
    for (const col of extraCols) obj[col] = c.extraMetrics[col] ?? 0;
    return obj;
  });

  const execRows = byExecutive.map((e) => {
    const obj: Record<string, string | number> = {
      EXECUTIVO: e.executivo,
      COORDENADOR: e.coordenador,
      TOTAL_CONDOMINIOS: e.totalCondominios,
      CONDOMINIOS_COM_VENDA: e.condominiosComVenda,
      QTD_VENDAS: config.qtdVendasCol ? e.qtdVendas : '—',
      CONVERSAO_PCT: e.conversaoPct !== null ? Number(e.conversaoPct.toFixed(2)) : '—',
    };
    for (const col of extraCols) obj[col] = e.extraMetrics[col] ?? 0;
    return obj;
  });

  const matRows = matrixRows.map((m) => {
    const obj: Record<string, string | number> = {
      COORDENADOR: m.coordenador,
      EXECUTIVO: m.executivo,
      CARTEIRA: m.carteira,
      TOTAL_CONDOMINIOS: m.totalCondominios,
      CONDOMINIOS_COM_VENDA: m.condominiosComVenda,
      QTD_VENDAS: config.qtdVendasCol ? m.qtdVendas : '—',
      CONVERSAO_PCT: m.conversaoPct !== null ? Number(m.conversaoPct.toFixed(2)) : '—',
    };
    for (const col of extraCols) obj[col] = m.extraMetrics[col] ?? 0;
    return obj;
  });

  downloadXlsx(
    [
      { name: 'Resumo_e_Formulas', rows: summarySheet },
      { name: 'Por_Coordenador', rows: coordRows },
      { name: 'Por_Executivo', rows: execRows },
      { name: 'Matriz_Performance', rows: matRows },
    ],
    `relatorio_executivo_performance_${periodLabel.replace(/\W+/g, '_')}.xlsx`
  );
}

export function exportPerformanceExecutivePdf(
  result: PerformanceComputationResult,
  sortedCoordinators: PerformanceEntityRow[],
  sortedExecutives: PerformanceEntityRow[],
  periodLabel: string,
  filterSummary: string
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const generatedAt = new Date().toLocaleString('pt-BR');
  const { totals, formulaDescription, config, matrixRows } = result;

  // Header
  doc.setFillColor(230, 0, 0);
  doc.rect(0, 0, 297, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('CLARO TERRITORY INTELLIGENCE — Relatório Executivo de Performance Comercial', 12, 9);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Gerado em ${generatedAt}`, 285, 9, { align: 'right' });

  doc.setTextColor(32, 33, 36);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Período: ${periodLabel}`, 12, 21);
  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(107, 114, 128);
  doc.text(`Filtros: ${filterSummary || 'Todos os registros'}`, 12, 25.5);
  doc.text(`Fórmula: ${formulaDescription}`, 12, 29.5);

  // Executive KPIs
  autoTable(doc, {
    startY: 33,
    head: [[
      'Registros filtrados',
      'Total de condomínios',
      'Condomínios com venda',
      'Quantidade de vendas',
      'Conversão (%)',
    ]],
    body: [[
      formatNumber(totals.recordsCount),
      formatNumber(totals.totalCondominios),
      result.hasCondominiosVendaMetric ? formatNumber(totals.condominiosComVenda) : 'Não mapeado',
      result.hasQtdVendasMetric ? formatNumber(totals.qtdVendas) : 'Não mapeado',
      totals.conversaoPct !== null ? formatPercent(totals.conversaoPct) : 'N/A',
    ]],
    theme: 'grid',
    headStyles: { fillColor: [32, 33, 36], textColor: 255, fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 10, fontStyle: 'bold', halign: 'center', textColor: [32, 33, 36] },
    margin: { left: 12, right: 12 },
  });

  // Vector Combo Charts side by side
  drawVectorComboChart(
    doc,
    'Visão por Coordenador (Top 10)',
    sortedCoordinators,
    'coordenador',
    12,
    55,
    133,
    68
  );

  drawVectorComboChart(
    doc,
    'Visão por Executivo (Top 10)',
    sortedExecutives,
    'executivo',
    152,
    55,
    133,
    68
  );

  // Executive Ranking Table (Top & Bottom)
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(32, 33, 36);
  doc.text('Ranking de Executivos (Maiores e Menores Resultados)', 12, 130);

  const rankedExecs = sortedExecutives.slice(0, 12);
  autoTable(doc, {
    startY: 132.5,
    head: [['Pos.', 'Executivo', 'Coordenador', 'Total cond.', 'Cond. c/ venda', 'Qtd. vendas', 'Conversão (%)']],
    body: rankedExecs.map((e, idx) => [
      `${idx + 1}º`,
      e.executivo,
      e.coordenador,
      formatNumber(e.totalCondominios),
      result.hasCondominiosVendaMetric ? formatNumber(e.condominiosComVenda) : '—',
      config.qtdVendasCol ? formatNumber(e.qtdVendas) : '—',
      e.conversaoPct !== null ? formatPercent(e.conversaoPct) : '—',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [230, 0, 0], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7.3 },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    margin: { left: 12, right: 12 },
  });

  // Page 2: Detailed Performance Matrix
  doc.addPage();
  doc.setFillColor(230, 0, 0);
  doc.rect(0, 0, 297, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Matriz de Performance Comercial — Detalhamento por Coordenador / Executivo / Carteira', 12, 6.8);

  const extraCols = config.extraMetricCols.slice(0, 3);
  autoTable(doc, {
    startY: 15,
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
    body: matrixRows.slice(0, 300).map((m) => [
      m.coordenador,
      m.executivo,
      m.carteira,
      formatNumber(m.totalCondominios),
      result.hasCondominiosVendaMetric ? formatNumber(m.condominiosComVenda) : '—',
      config.qtdVendasCol ? formatNumber(m.qtdVendas) : '—',
      ...extraCols.map((c) => formatNumber(m.extraMetrics[c] ?? 0)),
      m.conversaoPct !== null ? formatPercent(m.conversaoPct) : '—',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [32, 33, 36], textColor: 255, fontSize: 7 },
    bodyStyles: { fontSize: 6.8, cellPadding: 1.8 },
    margin: { left: 12, right: 12 },
    didDrawPage: (data) => {
      doc.setFontSize(7);
      doc.setTextColor(107, 114, 128);
      doc.text(
        `Claro Territory Intelligence · Página ${data.pageNumber} de ${doc.getNumberOfPages()}`,
        285,
        204,
        { align: 'right' }
      );
    },
  });

  doc.save(`relatorio_executivo_performance_${periodLabel.replace(/\W+/g, '_')}.pdf`);
}
