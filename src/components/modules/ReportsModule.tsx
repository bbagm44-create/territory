import { Download, FileSpreadsheet } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { downloadCsv, downloadXlsx, formatNumber } from '../../utils/formatters';

export function ReportsModule() {
  const {
    batches,
    activeBatch,
    activeRecords,
    comparison,
    executiveProfiles,
    portfolioSummaries,
    auditEvents,
  } = useTerritory();

  if (batches.length === 0 || !activeBatch) {
    return <EmptyDataState />;
  }

  const exportConsolidatedXlsx = () => {
    const normalizedRows = activeRecords.map((r) => ({
      PERIODO: r.periodLabel,
      COD_IMOVEL: r.codigoImovel,
      ENDERECO: r.enderecoCompleto,
      BAIRRO: r.bairro,
      CIDADE: r.cidade,
      UF: r.uf,
      CEP: r.cep,
      EXECUTIVO: r.executivo,
      COORDENADOR: r.coordenador,
      CARTEIRA: r.carteira,
      REGIONAL: r.regional,
      TIPOLOGIA: r.tipoImovel,
      STATUS: r.status,
      LATITUDE: r.latitude ?? '',
      LONGITUDE: r.longitude ?? '',
      FONTE_COORD: r.coordSource,
      VAGO: r.isVacant ? 'SIM' : 'NÃO',
      SEM_RESPONSAVEL: r.isUnassigned ? 'SIM' : 'NÃO',
      DUPLICADO: r.isDuplicateInBatch ? 'SIM' : 'NÃO',
      DIVERGENCIAS: r.divergenceReasons.join('; '),
      ARQUIVO_ORIGEM: r.sourceFileName,
      ABA_ORIGEM: r.sheetName,
      LINHA_ORIGINAL: r.rawRowNumber,
    }));

    const rawRows = activeRecords.map((r) => ({
      __ARQUIVO: r.sourceFileName,
      __ABA: r.sheetName,
      __LINHA: r.rawRowNumber,
      ...r.rawValues,
    }));

    downloadXlsx(
      [
        { name: 'Base_Tratada', rows: normalizedRows },
        { name: 'Base_Bruta_Original', rows: rawRows },
      ],
      `claro_base_completa_${activeBatch.periodKey}.xlsx`
    );
  };

  const exportComparisonXlsx = () => {
    if (!comparison) return;
    const summaryRows = [
      { Indicador: 'Período base', Valor: comparison.basePeriodLabel },
      { Indicador: 'Período comparado', Valor: comparison.targetPeriodLabel },
      { Indicador: 'Total comparados', Valor: comparison.counts.totalComparados },
      { Indicador: 'Mantidos', Valor: comparison.counts.mantidos },
      { Indicador: 'Transferidos', Valor: comparison.counts.transferidos },
      { Indicador: 'Mudança de executivo', Valor: comparison.counts.mudancaExecutivo },
      { Indicador: 'Mudança de carteira', Valor: comparison.counts.mudancaCarteira },
      { Indicador: 'Novos', Valor: comparison.counts.novos },
      { Indicador: 'Removidos', Valor: comparison.counts.removidos },
      { Indicador: 'Vagos', Valor: comparison.counts.vagos },
      { Indicador: 'Divergentes', Valor: comparison.counts.divergentes },
      { Indicador: 'Sem chave (base)', Valor: comparison.counts.semChaveBase },
      { Indicador: 'Sem chave (comparado)', Valor: comparison.counts.semChaveTarget },
    ];

    const detailRows = comparison.items.map((i) => ({
      COD_IMOVEL: i.codigoImovel,
      CLASSIFICACAO: i.classification,
      CATEGORIAS: i.categories.join(', '),
      ENDERECO: i.enderecoCompleto,
      CIDADE: i.cidade,
      UF: i.uf,
      EXECUTIVO_ANTES: i.executivoAntes,
      EXECUTIVO_DEPOIS: i.executivoDepois,
      CARTEIRA_ANTES: i.carteiraAntes,
      CARTEIRA_DEPOIS: i.carteiraDepois,
      COORDENADOR_ANTES: i.coordenadorAntes,
      COORDENADOR_DEPOIS: i.coordenadorDepois,
      STATUS_ANTES: i.statusAntes,
      STATUS_DEPOIS: i.statusDepois,
      DIVERGENCIAS: i.divergenceNotes.join(' | '),
    }));

    downloadXlsx(
      [
        { name: 'Resumo_Reconciliacao', rows: summaryRows },
        { name: 'Movimentacoes_Detalhe', rows: detailRows },
      ],
      `claro_comparativo_${comparison.basePeriodLabel.replace(/\W+/g, '_')}_vs_${comparison.targetPeriodLabel.replace(/\W+/g, '_')}.xlsx`
    );
  };

  const exportExecutivesAndPortfolios = () => {
    const execRows = executiveProfiles.map((e) => ({
      EXECUTIVO: e.name,
      COORDENADORES: e.coordenadores.join(', '),
      CARTEIRAS: e.carteiras.join(', '),
      TOTAL_IMOVEIS: e.totalImoveis,
      IMOVEIS_UNICOS: e.imoveisUnicos,
      ENDERECOS_UNICOS: e.enderecosUnicos,
      QTD_CIDADES: e.cidades.length,
      VAGOS: e.vagos,
      DIVERGENCIAS: e.divergencias,
      RECEBIDOS: e.recebidos,
      TRANSFERIDOS: e.transferidos,
      NOVOS: e.novos,
      REMOVIDOS: e.removidos,
    }));

    const cartRows = portfolioSummaries.map((p) => ({
      CARTEIRA: p.name,
      TOTAL_IMOVEIS: p.totalImoveis,
      IMOVEIS_UNICOS: p.imoveisUnicos,
      ENDERECOS_UNICOS: p.enderecosUnicos,
      QTD_EXECUTIVOS: p.executivos.length,
      QTD_CIDADES: p.cidades.length,
      VAGOS: p.vagos,
      SEM_RESPONSAVEL: p.semResponsavel,
      DIVERGENCIAS: p.divergencias,
      RECEBIDOS: p.recebidos,
      TRANSFERIDOS: p.transferidos,
      NOVOS: p.novos,
      REMOVIDOS: p.removidos,
    }));

    downloadXlsx(
      [
        { name: 'Executivos', rows: execRows },
        { name: 'Carteiras', rows: cartRows },
      ],
      `claro_executivos_carteiras_${activeBatch.periodKey}.xlsx`
    );
  };

  const exportDivergencesXlsx = () => {
    const rows = activeRecords
      .filter((r) => r.hasDivergence || r.isUnassigned || r.isVacant)
      .map((r) => ({
        COD_IMOVEL: r.codigoImovel,
        ENDERECO: r.enderecoCompleto,
        CIDADE: r.cidade,
        UF: r.uf,
        EXECUTIVO: r.executivo,
        CARTEIRA: r.carteira,
        STATUS: r.status,
        VAGO: r.isVacant ? 'SIM' : 'NÃO',
        SEM_RESPONSAVEL: r.isUnassigned ? 'SIM' : 'NÃO',
        DUPLICADO: r.isDuplicateInBatch ? 'SIM' : 'NÃO',
        DIVERGENCIAS: r.divergenceReasons.join('; '),
        ARQUIVO: r.sourceFileName,
        ABA: r.sheetName,
        LINHA: r.rawRowNumber,
      }));
    downloadCsv(rows, `claro_divergencias_${activeBatch.periodKey}.csv`);
  };

  const exportIntegrityReport = () => {
    const rows = batches.flatMap((b) =>
      b.sheets.map((s) => ({
        ARQUIVO: b.fileName,
        PERIODO: b.periodLabel,
        DATA_IMPORTACAO: b.uploadedAt,
        ABA: s.sheetName,
        LINHAS_EXCEL: s.totalRowsInExcel,
        LINHAS_PROCESSADAS: s.processedRows,
        LINHAS_REJEITADAS: s.rejectedRows,
        COLUNAS: s.columnCount,
        CAMPOS_VAZIOS: s.emptyCells,
        DUPLICIDADES: s.duplicateKeyCount,
        CHAVES_AUSENTES: s.missingKeyCount,
        PERCENTUAL_CONCLUIDO: `${s.processingPercent.toFixed(2)}%`,
        COLUNAS_NAO_MAPEADAS: s.unmappedColumns.join(', '),
      }))
    );
    downloadXlsx(
      [
        { name: 'Conferencia_Importacoes', rows },
        {
          name: 'Log_Auditoria',
          rows: auditEvents.map((e) => ({
            PERIODO: e.periodLabel,
            TIPO: e.type,
            SEVERIDADE: e.severity,
            CODIGO: e.codigoImovel,
            DESCRICAO: e.descricao,
            ORIGEM: e.origem,
          })),
        },
      ],
      'claro_relatorio_integridade_auditoria.xlsx'
    );
  };

  const reportCards = [
    {
      title: 'Base completa consolidada (Tratada + Bruta)',
      description: `Exporta 100% dos registros de ${activeBatch.periodLabel} em duas abas: camada tratada e camada bruta original com todas as colunas preservadas.`,
      meta: `${formatNumber(activeRecords.length)} registros · .xlsx`,
      actionLabel: 'Baixar Excel (.xlsx)',
      onClick: exportConsolidatedXlsx,
      disabled: false,
    },
    {
      title: 'Comparativo mensal e movimentações',
      description: comparison
        ? `Reconciliação completa entre ${comparison.basePeriodLabel} e ${comparison.targetPeriodLabel}, listando mantidos, transferidos, novos, removidos e divergências.`
        : 'Requer pelo menos duas bases mensais importadas para gerar o comparativo.',
      meta: comparison ? `${formatNumber(comparison.counts.totalComparados)} códigos cruzados · .xlsx` : 'Aguardando 2ª base',
      actionLabel: 'Baixar Comparativo',
      onClick: exportComparisonXlsx,
      disabled: !comparison,
    },
    {
      title: 'Consolidado de executivos e carteiras',
      description:
        'Resumo operacional com quantidade de imóveis, endereços únicos, cidades, vagos, recebidos e transferidos por executivo e carteira.',
      meta: `${formatNumber(executiveProfiles.length)} executivos · ${formatNumber(portfolioSummaries.length)} carteiras · .xlsx`,
      actionLabel: 'Baixar Consolidado',
      onClick: exportExecutivesAndPortfolios,
      disabled: false,
    },
    {
      title: 'Divergências, duplicidades e sem responsável',
      description:
        'Lista filtrada de registros que exigem saneamento cadastral, atribuição de executivo ou conferência de chave duplicada.',
      meta: `${formatNumber(
        activeRecords.filter((r) => r.hasDivergence || r.isUnassigned || r.isVacant).length
      )} ocorrências · .csv`,
      actionLabel: 'Baixar CSV',
      onClick: exportDivergencesXlsx,
      disabled: false,
    },
    {
      title: 'Relatório de integridade e conferência',
      description:
        'Evidência de importação de todas as bases e abas processadas, incluindo linhas lidas, processadas, rejeitadas justificadas e log de auditoria.',
      meta: `${batches.length} ${batches.length === 1 ? 'arquivo importado' : 'arquivos importados'} · .xlsx`,
      actionLabel: 'Baixar Conferência',
      onClick: exportIntegrityReport,
      disabled: false,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reportCards.map((card) => (
          <div
            key={card.title}
            className="flex flex-col justify-between rounded-lg border border-[#E5E7EB] bg-white p-5"
          >
            <div>
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#F5F6F8] text-[#E60000] shrink-0">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#202124]">{card.title}</h2>
                  <div className="mt-0.5 text-[11px] font-mono text-[#6B7280] tabular-nums">
                    {card.meta}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-[#6B7280]">
                {card.description}
              </p>
            </div>
            <div className="mt-5">
              <button
                onClick={card.onClick}
                disabled={card.disabled}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 text-[13px] font-medium text-[#202124] transition-colors hover:border-[#E60000] hover:text-[#E60000] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {card.actionLabel}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
