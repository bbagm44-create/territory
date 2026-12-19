import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MduCondoHistory, MduDatasetResult, MduSaleRecord } from '../engine/mduEngine';
import { downloadXlsx, formatNumber, formatPercent } from './formatters';

function buildSaleExportRows(rows: MduSaleRecord[]) {
  return rows.map((r) => ({
    CD_IMOVEL: r.cdImovel,
    CONDOMINIO: r.condominioNome,
    ENDERECO: r.endereco,
    NR_CEP: r.nrCep,
    CIDADE: r.cidade,
    EXECUTIVO_RESPONSAVEL: r.executivoResponsavel || 'Sem responsável',
    COORDENADOR: r.coordenador,
    CD_LOGIN_VENDEDOR: r.cdLoginVendedor,
    VENDEDOR_IDENTIFICADO: r.vendedorIdentificado || 'Não identificado',
    NR_CONTRATO: r.nrContrato,
    DT_VENDA: r.dtVendaDisplay || r.dtVendaRaw,
    NM_INDICADOR_NEGOCIO: r.nmIndicadorNegocio,
    TIPO_EVENTO: r.eventType,
    PRODUTO_ATUAL: r.produtoAtual,
    NM_CANAL_VENDA_GRUPO: r.nmCanalVendaGrupo,
    NM_CANAL_VENDA_SUBGRUPO: r.nmCanalVendaSubgrupo,
    QT: r.qt,
    STATUS_CONFRONTO: r.status,
    OBSERVACAO: r.statusNote,
    DUPLICIDADE_EXATA: r.isDuplicateExact ? 'SIM' : 'NÃO',
    PRODUTOS_NO_CONTRATO: r.contractMultiProductCount,
    ABA_ORIGEM: r.sourceSheet,
    LINHA_ORIGEM: r.sourceRow,
  }));
}

function addPdfHeader(doc: jsPDF, title: string) {
  const generatedAt = new Date().toLocaleString('pt-BR');
  doc.setFillColor(230, 0, 0);
  doc.rect(0, 0, 297, 13, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`CLARO TERRITORY INTELLIGENCE — ${title}`, 12, 8.5);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Gerado em ${generatedAt}`, 285, 8.5, { align: 'right' });
}

export function exportMduExecutivePdf(dataset: MduDatasetResult): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addPdfHeader(doc, 'MDU — Relatório Executivo de Inteligência e Auditoria de Vendas');

  const { kpis } = dataset;
  doc.setTextColor(32, 33, 36);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Base: ${dataset.fileName} (${dataset.periodLabel}) · Carteira ref.: ${dataset.portfolioSourceLabel}`, 12, 20);

  autoTable(doc, {
    startY: 24,
    head: [[
      'Total Imóveis',
      'Condomínios',
      'Contratos',
      'Vendas Brutas',
      'Instalações',
      'Vendas Premium',
      'Outros Canais',
      'Divergências',
    ]],
    body: [[
      formatNumber(kpis.totalImoveis),
      formatNumber(kpis.totalCondominios),
      formatNumber(kpis.totalContratos),
      formatNumber(kpis.vendasBrutas),
      formatNumber(kpis.instalacoes),
      formatNumber(kpis.vendasPremium),
      formatNumber(kpis.vendasOutrosCanais),
      formatNumber(kpis.divergenciasAtribuicao),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [32, 33, 36], textColor: 255, fontSize: 7.5, halign: 'center' },
    bodyStyles: { fontSize: 9.5, fontStyle: 'bold', halign: 'center' },
    margin: { left: 12, right: 12 },
  });

  // Ranking executivos
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Ranking de Vendas por Executivo (Top 15)', 12, 48);
  autoTable(doc, {
    startY: 50.5,
    head: [['Pos.', 'Executivo / Login', 'Vendas Brutas', 'Instalações', 'Contratos', 'Condomínios', 'Conflitos', 'Conv. (%)']],
    body: dataset.byExecutive.slice(0, 15).map((e, i) => [
      `${i + 1}º`,
      e.name,
      formatNumber(e.vendasBrutas),
      formatNumber(e.instalacoes),
      formatNumber(e.contratosUnicos),
      formatNumber(e.condominiosUnicos),
      formatNumber(e.conflitos),
      e.conversaoPct !== null ? formatPercent(e.conversaoPct) : '—',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [230, 0, 0], textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 7 },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
    margin: { left: 12, right: 12 },
  });

  const afterRankY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120) + 6;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Regras de integridade e cálculo:', 12, afterRankY);
  doc.setFontSize(6.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(75, 85, 99);
  dataset.calculationRules.forEach((rule, idx) => {
    doc.text(`• ${rule}`, 12, afterRankY + 4 + idx * 3.8);
  });

  doc.save(`mdu_relatorio_executivo_${dataset.periodLabel.replace(/\W+/g, '_')}.pdf`);
}

export function exportMduDetailedExcel(dataset: MduDatasetResult): void {
  downloadXlsx(
    [
      {
        name: 'Resumo_Indicadores',
        rows: [
          { Indicador: 'Arquivo', Valor: dataset.fileName },
          { Indicador: 'Período', Valor: dataset.periodLabel },
          { Indicador: 'Carteira referência', Valor: dataset.portfolioSourceLabel },
          { Indicador: 'Total de imóveis', Valor: dataset.kpis.totalImoveis },
          { Indicador: 'Total de condomínios', Valor: dataset.kpis.totalCondominios },
          { Indicador: 'Total de contratos', Valor: dataset.kpis.totalContratos },
          { Indicador: 'Vendas Brutas', Valor: dataset.kpis.vendasBrutas },
          { Indicador: 'Instalações', Valor: dataset.kpis.instalacoes },
          { Indicador: 'Executivos vendedores', Valor: dataset.kpis.executivosVendedores },
          { Indicador: 'Coordenadores', Valor: dataset.kpis.coordenadores },
          { Indicador: 'Condomínios com vendas', Valor: dataset.kpis.condominiosComVendas },
          { Indicador: 'Condomínios sem vendas', Valor: dataset.kpis.condominiosSemVendas },
          { Indicador: 'Vendas Premium', Valor: dataset.kpis.vendasPremium },
          { Indicador: 'Vendas outros canais', Valor: dataset.kpis.vendasOutrosCanais },
          { Indicador: 'Divergências de atribuição', Valor: dataset.kpis.divergenciasAtribuicao },
          { Indicador: 'Vendas fora da carteira', Valor: dataset.kpis.vendasForaCarteira },
          { Indicador: 'Logins não identificados', Valor: dataset.kpis.loginsNaoIdentificados },
          { Indicador: 'Imóveis vagos', Valor: dataset.kpis.imoveisVagosConflito },
        ],
      },
      { name: 'Auditoria_Vendas', rows: buildSaleExportRows(dataset.sales) },
      { name: 'Central_Conflitos', rows: buildSaleExportRows(dataset.conflicts) },
      {
        name: 'Ranking_Executivos',
        rows: dataset.byExecutive.map((e, i) => ({
          POS: i + 1,
          EXECUTIVO: e.name,
          VENDAS_BRUTAS: e.vendasBrutas,
          INSTALACOES: e.instalacoes,
          CONTRATOS: e.contratosUnicos,
          CONDOMINIOS: e.condominiosUnicos,
          VENDAS_PREMIUM: e.vendasPremium,
          CONFLITOS: e.conflitos,
          CONVERSAO_PCT: e.conversaoPct !== null ? Number(e.conversaoPct.toFixed(2)) : '—',
        })),
      },
      {
        name: 'Tabela_Logins',
        rows: dataset.loginLookup.map((l) => ({
          LOGIN: l.login,
          NOME_VENDEDOR: l.nomeVendedor,
          COORDENADOR: l.coordenador,
          EQUIPE: l.equipe,
          ABA_ORIGEM: l.sourceSheet,
          LINHA: l.sourceRow,
        })),
      },
    ],
    `mdu_detalhado_${dataset.periodLabel.replace(/\W+/g, '_')}.xlsx`
  );
}

export function exportMduConflictsPdf(dataset: MduDatasetResult): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addPdfHeader(doc, 'MDU — Relatório de Conflitos e Auditoria de Carteira');

  doc.setTextColor(32, 33, 36);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'Nota gerencial: uma venda realizada por profissional diferente do responsável pelo condomínio não comprova irregularidade; trata-se de apontamento para conferência.',
    12,
    20
  );

  autoTable(doc, {
    startY: 25,
    head: [['Condomínio', 'CD_IMOVEL', 'Responsável', 'Vendedor', 'Login', 'Contrato', 'Data', 'Canal', 'Status']],
    body: dataset.conflicts.slice(0, 400).map((r) => [
      (r.condominioNome || r.endereco || '—').slice(0, 28),
      r.cdImovel || '—',
      (r.executivoResponsavel || 'Sem resp.').slice(0, 22),
      (r.vendedorIdentificado || 'Não ident.').slice(0, 22),
      r.cdLoginVendedor || '—',
      r.nrContrato || '—',
      r.dtVendaDisplay || '—',
      (r.nmCanalVendaGrupo || '—').slice(0, 18),
      r.status,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [230, 0, 0], textColor: 255, fontSize: 6.8 },
    bodyStyles: { fontSize: 6.3, cellPadding: 1.4 },
    margin: { left: 12, right: 12 },
  });

  doc.save(`mdu_conflitos_${dataset.periodLabel.replace(/\W+/g, '_')}.pdf`);
}

export function exportMduExecutiveIndividual(dataset: MduDatasetResult, execName: string): void {
  const related = dataset.sales.filter(
    (s) =>
      s.vendedorIdentificado === execName ||
      s.executivoResponsavel === execName ||
      s.cdLoginVendedor === execName
  );
  downloadXlsx(
    [{ name: 'Registros_Executivo', rows: buildSaleExportRows(related) }],
    `mdu_executivo_${execName.replace(/\W+/g, '_').toLowerCase()}.xlsx`
  );
}

export function exportMduCondoReport(condo: MduCondoHistory): void {
  downloadXlsx(
    [
      {
        name: 'Resumo_Condominio',
        rows: [
          { Campo: 'CD_IMOVEL', Valor: condo.cdImovel },
          { Campo: 'Condomínio', Valor: condo.condominioNome },
          { Campo: 'Endereço', Valor: condo.enderecoCompleto },
          { Campo: 'CEP', Valor: condo.nrCep },
          { Campo: 'Cidade', Valor: condo.cidade },
          { Campo: 'Responsável cadastrado', Valor: condo.responsavelCadastrado || 'Sem responsável' },
          { Campo: 'Coordenador', Valor: condo.coordenador },
          { Campo: 'Contratos únicos', Valor: condo.contratosUnicos.length },
          { Campo: 'Vendas Brutas', Valor: condo.vendasBrutas },
          { Campo: 'Instalações', Valor: condo.instalacoes },
          { Campo: 'Divergências', Valor: condo.divergencias.length },
        ],
      },
      { name: 'Historico_Vendas', rows: buildSaleExportRows(condo.sales) },
    ],
    `mdu_condominio_${condo.cdImovel.replace(/\W+/g, '_')}.xlsx`
  );
}

export function exportMduRankingExcel(dataset: MduDatasetResult): void {
  downloadXlsx(
    [
      {
        name: 'Ranking_Executivos',
        rows: dataset.byExecutive.map((e, i) => ({
          POS: i + 1,
          EXECUTIVO: e.name,
          VENDAS_BRUTAS: e.vendasBrutas,
          INSTALACOES: e.instalacoes,
          CONTRATOS: e.contratosUnicos,
          CONDOMINIOS: e.condominiosUnicos,
          CONFLITOS: e.conflitos,
          CONVERSAO_PCT: e.conversaoPct !== null ? Number(e.conversaoPct.toFixed(2)) : '—',
        })),
      },
      {
        name: 'Ranking_Coordenadores',
        rows: dataset.byCoordinator.map((c, i) => ({
          POS: i + 1,
          COORDENADOR: c.name,
          VENDAS_BRUTAS: c.vendasBrutas,
          INSTALACOES: c.instalacoes,
          CONTRATOS: c.contratosUnicos,
          CONDOMINIOS: c.condominiosUnicos,
          CONFLITOS: c.conflitos,
        })),
      },
      {
        name: 'Ranking_Cidades',
        rows: dataset.byCity.map((c, i) => ({
          POS: i + 1,
          CIDADE: c.name,
          VENDAS_BRUTAS: c.vendasBrutas,
          INSTALACOES: c.instalacoes,
          CONTRATOS: c.contratosUnicos,
        })),
      },
    ],
    `mdu_ranking_vendas_${dataset.periodLabel.replace(/\W+/g, '_')}.xlsx`
  );
}
