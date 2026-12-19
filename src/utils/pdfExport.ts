import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AddressMovementRow,
  MovementCenterResult,
} from '../engine/movementCenterEngine';
import { formatNumber } from './formatters';

export function exportMovementCenterPdf(
  result: MovementCenterResult,
  rowsToExport: AddressMovementRow[],
  filterLabel: string
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const { equivalence, stats, matrix } = result;
  const generatedAt = new Date().toLocaleString('pt-BR');

  // Header bar
  doc.setFillColor(230, 0, 0);
  doc.rect(0, 0, 297, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('CLARO TERRITORY INTELLIGENCE — Central de Movimentação de Endereços', 12, 9);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Gerado em ${generatedAt}`, 285, 9, { align: 'right' });

  // Comparison metadata & equivalence validation
  doc.setTextColor(32, 33, 36);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Comparativo: ${equivalence.basePeriodLabel} (${equivalence.baseFileName})  →  ${equivalence.targetPeriodLabel} (${equivalence.targetFileName})`,
    12,
    22
  );
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(107, 114, 128);
  doc.text(`Validação de chave: ${equivalence.equivalenceNote}`, 12, 27);
  doc.text(`Filtro aplicado: ${filterLabel} · Registros neste relatório: ${formatNumber(rowsToExport.length)}`, 12, 31.5);

  // KPI Summary table
  autoTable(doc, {
    startY: 35,
    head: [[
      'Novos registros',
      'Transferências',
      'Atribuídos',
      'Desocupados',
      'Removidos',
      'Mantidos',
      'Divergências',
    ]],
    body: [[
      formatNumber(stats.novosRegistros),
      formatNumber(stats.transferidos),
      formatNumber(stats.atribuidos),
      formatNumber(stats.desocupados),
      formatNumber(stats.removidos),
      formatNumber(stats.mantidos),
      formatNumber(stats.divergentes),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [32, 33, 36], textColor: 255, fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 10, fontStyle: 'bold', halign: 'center', textColor: [32, 33, 36] },
    margin: { left: 12, right: 12 },
  });

  // Top transfer pairs summary
  let nextY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 52;
  nextY += 6;

  if (matrix.pairs.length > 0) {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(32, 33, 36);
    doc.text('Principais fluxos de transferência (Origem → Destino)', 12, nextY);

    autoTable(doc, {
      startY: nextY + 2,
      head: [['Executivo de origem', 'Executivo de destino', 'Qtd. imóveis transferidos']],
      body: matrix.pairs.slice(0, 15).map((p) => [
        p.fromExecutive,
        p.toExecutive,
        formatNumber(p.count),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [230, 0, 0], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: { 2: { halign: 'right' } },
      margin: { left: 12, right: 12 },
    });

    nextY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY) + 7;
  }

  // Detail movements table (cap at 500 rows for PDF rendering performance with explicit note)
  const pdfRows = rowsToExport.slice(0, 500);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(32, 33, 36);
  doc.text(
    `Detalhamento das movimentações${rowsToExport.length > 500 ? ` (exibindo 500 de ${formatNumber(rowsToExport.length)} — exporte em Excel para 100%)` : ''}`,
    12,
    nextY
  );

  autoTable(doc, {
    startY: nextY + 2,
    head: [[
      'Código',
      'Endereço',
      'Cidade / CEP',
      'Exec. anterior',
      'Cart. ant.',
      'Exec. atual',
      'Cart. atual',
      'Tipo',
    ]],
    body: pdfRows.map((r) => [
      r.codigoImovel,
      (r.enderecoCompleto || '—').slice(0, 42),
      [r.cidade, r.cep].filter(Boolean).join(' / ') || '—',
      (r.executivoAnterior || '—').slice(0, 22),
      (r.carteiraAnterior || '—').slice(0, 16),
      (r.executivoAtual || '—').slice(0, 22),
      (r.carteiraAtual || '—').slice(0, 16),
      r.classification,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [32, 33, 36], textColor: 255, fontSize: 6.5 },
    bodyStyles: { fontSize: 6.3, cellPadding: 1.5 },
    margin: { left: 12, right: 12 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7);
      doc.setTextColor(107, 114, 128);
      doc.text(
        `Claro Territory Intelligence · Página ${data.pageNumber} de ${pageCount}`,
        285,
        204,
        { align: 'right' }
      );
    },
  });

  const safeBase = equivalence.basePeriodLabel.replace(/\W+/g, '_');
  const safeTarget = equivalence.targetPeriodLabel.replace(/\W+/g, '_');
  doc.save(`central_movimentacao_${safeBase}_vs_${safeTarget}.pdf`);
}
