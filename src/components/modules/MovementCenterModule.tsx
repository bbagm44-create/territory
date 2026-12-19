import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Grid3X3,
  Search,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import {
  AddressMovementClassification,
  AddressMovementRow,
  buildMovementCenter,
  MOVEMENT_CLASSIFICATIONS,
} from '../../engine/movementCenterEngine';
import { EmptyDataState } from '../shared/EmptyDataState';
import { downloadXlsx, formatNumber, normalizeText } from '../../utils/formatters';
import { exportMovementCenterPdf } from '../../utils/pdfExport';

type CenterTab = 'tabela' | 'executivo' | 'matriz';

const CLASS_STYLE: Record<AddressMovementClassification, string> = {
  MANTIDO: 'text-[#374151]',
  TRANSFERIDO: 'font-semibold text-[#E60000]',
  'NOVO REGISTRO': 'font-semibold text-[#15803D]',
  REMOVIDO: 'font-medium text-[#6B7280]',
  ATRIBUÍDO: 'font-semibold text-[#0369A1]',
  DESOCUPADO: 'font-semibold text-[#B45309]',
  DIVERGENTE: 'font-semibold text-[#B91C1C]',
};

export function MovementCenterModule() {
  const {
    batches,
    baseBatchId,
    targetBatchId,
    setComparisonBatches,
    allRecordsByBatch,
    openRecordDrawer,
    setActiveModule,
  } = useTerritory();

  const [tab, setTab] = useState<CenterTab>('tabela');
  const [classFilter, setClassFilter] = useState<string>('');
  const [execFilter, setExecFilter] = useState<string>('');
  const [cartFilter, setCartFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Executive tracking state
  const [selectedExec, setSelectedExec] = useState<string>('');
  const [execSubView, setExecSubView] = useState<'recebidos' | 'entregues' | 'mantidos'>('recebidos');

  // Transfer matrix drilldown state
  const [matrixSelection, setMatrixSelection] = useState<{
    label: string;
    records: AddressMovementRow[];
  } | null>(null);
  const [matrixLimit, setMatrixLimit] = useState<number>(15);

  const baseBatch = useMemo(
    () => batches.find((b) => b.id === baseBatchId) ?? (batches.length >= 2 ? batches[batches.length - 2] : null),
    [batches, baseBatchId]
  );

  const targetBatch = useMemo(
    () => batches.find((b) => b.id === targetBatchId) ?? (batches.length >= 1 ? batches[batches.length - 1] : null),
    [batches, targetBatchId]
  );

  const result = useMemo(() => {
    if (!baseBatch || !targetBatch || baseBatch.id === targetBatch.id) return null;
    const baseRecs = allRecordsByBatch[baseBatch.id] ?? [];
    const targetRecs = allRecordsByBatch[targetBatch.id] ?? [];
    return buildMovementCenter(baseBatch, baseRecs, targetBatch, targetRecs);
  }, [baseBatch, targetBatch, allRecordsByBatch]);

  const activeExecKey = useMemo(() => {
    if (!result) return '';
    if (selectedExec && result.trackingByExecutive[selectedExec]) return selectedExec;
    // Default to executive with highest total movement volume
    const sorted = [...result.executivesList].sort((a, b) => {
      const ta = result.trackingByExecutive[a];
      const tb = result.trackingByExecutive[b];
      return (tb.recebidosTotal + tb.entreguesTotal) - (ta.recebidosTotal + ta.entreguesTotal);
    });
    return sorted[0] ?? '';
  }, [result, selectedExec]);

  const carteiraOptions = useMemo(() => {
    if (!result) return [];
    const set = new Set<string>();
    for (const r of result.rows) {
      if (r.carteiraAnterior && r.carteiraAnterior !== '—') set.add(r.carteiraAnterior);
      if (r.carteiraAtual && r.carteiraAtual !== '—') set.add(r.carteiraAtual);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [result]);

  const filteredRows = useMemo(() => {
    if (!result) return [];
    const q = normalizeText(search);
    return result.rows.filter((r) => {
      if (classFilter === 'DIVERGENTE') {
        if (r.classification !== 'DIVERGENTE' && !r.hasDivergenceFlag) return false;
      } else if (classFilter && r.classification !== classFilter) {
        return false;
      }
      if (execFilter && r.executivoAnterior !== execFilter && r.executivoAtual !== execFilter) {
        return false;
      }
      if (cartFilter && r.carteiraAnterior !== cartFilter && r.carteiraAtual !== cartFilter) {
        return false;
      }
      if (q) {
        const hay = normalizeText(
          `${r.codigoImovel} ${r.enderecoCompleto} ${r.cidade} ${r.cep} ${r.executivoAnterior} ${r.executivoAtual} ${r.carteiraAnterior} ${r.carteiraAtual} ${r.coordenadorAnterior} ${r.coordenadorAtual}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result, classFilter, execFilter, cartFilter, search]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  if (batches.length < 2) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#E5E7EB] bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#E60000]">
          <ArrowLeftRight className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold text-[#202124]">
          Central de Movimentação de Endereços
        </h2>
        <p className="mt-2 text-[14px] text-[#6B7280]">
          Para identificar entradas, saídas, atribuições, desocupações e transferências entre executivos e carteiras, importe pelo menos duas bases mensais (ex.: <strong>outubro.xlsx</strong> e <strong>novembro.xlsx</strong>).
        </p>
        <p className="mt-2 text-[12px] text-[#6B7280]">
          Base atual carregada: <strong className="text-[#202124]">{batches[0].periodLabel}</strong> ({batches[0].fileName})
        </p>
        <button
          onClick={() => setActiveModule('importacao')}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-[#E60000] px-5 text-[14px] font-medium text-white hover:bg-[#B80000] cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          Importar segunda base mensal
        </button>
      </div>
    );
  }

  const handleExportExcel = () => {
    if (!result) return;
    const { equivalence, stats, matrix, trackingByExecutive } = result;

    const summaryRows = [
      { Indicador: 'Período anterior', Valor: `${equivalence.basePeriodLabel} (${equivalence.baseFileName})` },
      { Indicador: 'Período atual', Valor: `${equivalence.targetPeriodLabel} (${equivalence.targetFileName})` },
      { Indicador: 'Chave base', Valor: equivalence.baseKeyColumns.join(', ') || 'Não mapeada' },
      { Indicador: 'Chave atual', Valor: equivalence.targetKeyColumns.join(', ') || 'Não mapeada' },
      { Indicador: 'Equivalência validada', Valor: equivalence.isEquivalent ? 'SIM' : 'NÃO' },
      { Indicador: 'Códigos únicos cruzados', Valor: equivalence.matchedUniqueKeys },
      { Indicador: 'Total de novos registros', Valor: stats.novosRegistros },
      { Indicador: 'Total de transferências', Valor: stats.transferidos },
      { Indicador: 'Total de imóveis recebidos (Transf. + Atrib. + Novos)', Valor: stats.totalRecebidos },
      { Indicador: 'Total de imóveis transferidos p/ outros executivos', Valor: stats.totalTransferidosOutros },
      { Indicador: 'Total de imóveis atribuídos', Valor: stats.atribuidos },
      { Indicador: 'Total de imóveis desocupados', Valor: stats.desocupados },
      { Indicador: 'Total de imóveis removidos', Valor: stats.removidos },
      { Indicador: 'Total de imóveis mantidos', Valor: stats.mantidos },
      { Indicador: 'Total de divergências', Valor: stats.divergentes },
      { Indicador: 'Mudança de endereço mantendo mesmo código', Valor: stats.comMudancaEnderecoMesmoCodigo },
    ];

    const detailRows = filteredRows.map((r) => ({
      CODIGO_IMOVEL: r.codigoImovel,
      ENDERECO_COMPLETO: r.enderecoCompleto,
      CIDADE: r.cidade,
      CEP: r.cep,
      EXECUTIVO_ANTERIOR: r.executivoAnterior,
      CARTEIRA_ANTERIOR: r.carteiraAnterior,
      COORDENADOR_ANTERIOR: r.coordenadorAnterior,
      EXECUTIVO_ATUAL: r.executivoAtual,
      CARTEIRA_ATUAL: r.carteiraAtual,
      COORDENADOR_ATUAL: r.coordenadorAtual,
      TIPO_MOVIMENTACAO: r.classification,
      PERIODO_ANTERIOR: r.periodoAnterior,
      PERIODO_ATUAL: r.periodoAtual,
      MUDOU_ENDERECO_MESMO_ID: r.addressChangedSameId ? 'SIM' : 'NÃO',
      MUDOU_CARTEIRA: r.carteiraChanged ? 'SIM' : 'NÃO',
      DIVERGENCIAS: r.divergenceReasons.join(' | '),
    }));

    const matrixRows = matrix.origins.map((from) => {
      const rowObj: Record<string, string | number> = { EXECUTIVO_ORIGEM: from };
      for (const to of matrix.destinations) {
        rowObj[to] = matrix.cells[from]?.[to]?.length ?? 0;
      }
      rowObj.TOTAL_ENTREGUE = matrix.rowTotals[from] ?? 0;
      return rowObj;
    });

    const execRows = result.executivesList.map((exec) => {
      const t = trackingByExecutive[exec];
      return {
        EXECUTIVO: exec,
        MANTIDOS: t.mantidos,
        RECEBIDOS_TOTAL: t.recebidosTotal,
        RECEBIDOS_TRANSFERENCIA: t.recebidosDeTransferencia,
        RECEBIDOS_ATRIBUIDOS: t.recebidosAtribuidos,
        RECEBIDOS_NOVOS: t.recebidosNovos,
        ENTREGUES_TOTAL: t.entreguesTotal,
        ENTREGUES_TRANSFERENCIA: t.entreguesPorTransferencia,
        ENTREGUES_DESOCUPADOS: t.entreguesDesocupados,
        ENTREGUES_REMOVIDOS: t.entreguesRemovidos,
        ORIGENS: t.origens.map((o) => `${o.executive} (${o.count})`).join('; '),
        DESTINOS: t.destinos.map((d) => `${d.executive} (${d.count})`).join('; '),
      };
    });

    const divRows = result.rows
      .filter((r) => r.classification === 'DIVERGENTE' || r.hasDivergenceFlag)
      .map((r) => ({
        CODIGO_IMOVEL: r.codigoImovel,
        CLASSIFICACAO: r.classification,
        ENDERECO: r.enderecoCompleto,
        EXECUTIVO_ANTERIOR: r.executivoAnterior,
        EXECUTIVO_ATUAL: r.executivoAtual,
        MOTIVOS_DIVERGENCIA: r.divergenceReasons.join(' | '),
      }));

    downloadXlsx(
      [
        { name: 'Resumo_Indicadores', rows: summaryRows },
        { name: 'Movimentacoes', rows: detailRows },
        { name: 'Matriz_Transferencias', rows: matrixRows },
        { name: 'Rastreamento_Executivo', rows: execRows },
        { name: 'Divergencias', rows: divRows },
      ],
      `central_movimentacao_${equivalence.basePeriodLabel.replace(/\W+/g, '_')}_vs_${equivalence.targetPeriodLabel.replace(/\W+/g, '_')}.xlsx`
    );
  };

  const handleExportPdf = () => {
    if (!result) return;
    const label = [
      classFilter ? `Tipo: ${classFilter}` : 'Todos os tipos',
      execFilter ? `Executivo: ${execFilter}` : '',
      cartFilter ? `Carteira: ${cartFilter}` : '',
      search ? `Busca: "${search}"` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    exportMovementCenterPdf(result, filteredRows, label);
  };

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeTracking = result && activeExecKey ? result.trackingByExecutive[activeExecKey] : null;
  const visibleOrigins = result ? result.matrix.origins.slice(0, matrixLimit) : [];
  const visibleDests = result ? result.matrix.destinations.slice(0, matrixLimit) : [];
  const maxMatrixCell = result
    ? Math.max(1, ...result.matrix.pairs.map((p) => p.count))
    : 1;

  return (
    <div className="space-y-5">
      {/* Top Controls: Period Comparison + Exports */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Período anterior (base)
              </label>
              <select
                value={baseBatch?.id ?? ''}
                onChange={(e) => {
                  setComparisonBatches(e.target.value, targetBatch?.id ?? batches[batches.length - 1].id);
                  setPage(1);
                  setMatrixSelection(null);
                }}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.periodLabel} ({b.fileName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Período atual (comparado)
              </label>
              <select
                value={targetBatch?.id ?? ''}
                onChange={(e) => {
                  setComparisonBatches(baseBatch?.id ?? batches[0].id, e.target.value);
                  setPage(1);
                  setMatrixSelection(null);
                }}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.periodLabel} ({b.fileName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportExcel}
              disabled={!result}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar Excel (.xlsx)
            </button>
            <button
              onClick={handleExportPdf}
              disabled={!result}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[#E60000] px-3.5 text-[12px] font-medium text-white hover:bg-[#B80000] disabled:opacity-40 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              Exportar PDF
            </button>
          </div>
        </div>

        {baseBatch && targetBatch && baseBatch.id === targetBatch.id && (
          <div className="mt-3 text-[12px] text-[#B45309]">
            Selecione dois períodos distintos para executar o cruzamento completo.
          </div>
        )}
      </div>

      {result && (
        <>
          {/* Key Equivalence Validation Bar */}
          <div
            className={`rounded-lg border px-4 py-3 text-[12px] ${
              result.equivalence.isEquivalent
                ? 'border-[#E5E7EB] bg-white text-[#374151]'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                {result.equivalence.isEquivalent ? (
                  <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <strong className="font-semibold text-[#202124]">
                    Validação de equivalência (COD_IMOVEL / CD_IMOVEL):
                  </strong>{' '}
                  {result.equivalence.equivalenceNote}
                </div>
              </div>
              <button
                onClick={() => setActiveModule('importacao')}
                className="text-[12px] font-medium text-[#E60000] hover:underline whitespace-nowrap cursor-pointer"
              >
                Ajustar mapeamento
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6B7280] font-mono tabular-nums">
              <span>
                Base: {result.equivalence.baseKeyColumns.join('/') || 'ausente'} ({formatNumber(result.equivalence.baseWithKey)}/{formatNumber(result.equivalence.baseTotalRows)} com chave · {formatNumber(result.equivalence.baseDuplicateRows)} dup.)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Atual: {result.equivalence.targetKeyColumns.join('/') || 'ausente'} ({formatNumber(result.equivalence.targetWithKey)}/{formatNumber(result.equivalence.targetTotalRows)} com chave · {formatNumber(result.equivalence.targetDuplicateRows)} dup.)
              </span>
            </div>
          </div>

          {/* 7 Required Dynamic Indicators + Mantidos & Atribuídos */}
          <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              {
                label: 'Novos registros',
                value: result.stats.novosRegistros,
                sub: 'Entradas inéditas',
                color: 'text-[#15803D]',
                filter: 'NOVO REGISTRO',
              },
              {
                label: 'Transferências',
                value: result.stats.transferidos,
                sub: 'Troca de executivo',
                color: 'text-[#E60000]',
                filter: 'TRANSFERIDO',
              },
              {
                label: 'Imóveis recebidos',
                value: result.stats.totalRecebidos,
                sub: 'Transf. + atrib. + novos',
                color: 'text-[#202124]',
                filter: '',
              },
              {
                label: 'Transf. p/ outros',
                value: result.stats.totalTransferidosOutros,
                sub: `${formatNumber(result.matrix.pairs.length)} pares origem→dest.`,
                color: 'text-[#E60000]',
                filter: 'TRANSFERIDO',
              },
              {
                label: 'Removidos',
                value: result.stats.removidos,
                sub: 'Saíram da base',
                color: 'text-[#6B7280]',
                filter: 'REMOVIDO',
              },
              {
                label: 'Desocupados',
                value: result.stats.desocupados,
                sub: `${formatNumber(result.stats.atribuidos)} atribuídos`,
                color: 'text-[#B45309]',
                filter: 'DESOCUPADO',
              },
              {
                label: 'Divergências',
                value: result.stats.divergentes,
                sub: `${formatNumber(result.stats.comMudancaEnderecoMesmoCodigo)} end. alterado`,
                color: 'text-[#B91C1C]',
                filter: 'DIVERGENTE',
              },
            ].map((card) => (
              <button
                key={card.label}
                onClick={() => {
                  setClassFilter(classFilter === card.filter && card.filter !== '' ? '' : card.filter);
                  setTab('tabela');
                  setPage(1);
                }}
                className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  classFilter === card.filter && card.filter !== ''
                    ? 'border-[#E60000] bg-[#FEF2F2]/40'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
                }`}
              >
                <div className="text-[11px] font-medium text-[#6B7280] truncate">{card.label}</div>
                <div className={`mt-1 font-mono text-[22px] font-semibold tabular-nums ${card.color}`}>
                  {formatNumber(card.value)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#6B7280] truncate">{card.sub}</div>
              </button>
            ))}
          </section>

          {/* Sub-module Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#E5E7EB]/60 p-1">
              <button
                onClick={() => setTab('tabela')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                  tab === 'tabela' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280] hover:text-[#202124]'
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Tabela de Movimentações ({formatNumber(result.rows.length)})
              </button>
              <button
                onClick={() => setTab('executivo')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                  tab === 'executivo' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280] hover:text-[#202124]'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Rastreamento por Executivo
              </button>
              <button
                onClick={() => setTab('matriz')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                  tab === 'matriz' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280] hover:text-[#202124]'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                Matriz de Transferências ({formatNumber(result.matrix.grandTotal)})
              </button>
            </div>

            <div className="text-[12px] text-[#6B7280] tabular-nums">
              Mantidos: <strong className="text-[#202124]">{formatNumber(result.stats.mantidos)}</strong>
              <span className="mx-2" aria-hidden="true">·</span>
              Atribuídos: <strong className="text-[#0369A1]">{formatNumber(result.stats.atribuidos)}</strong>
              <span className="mx-2" aria-hidden="true">·</span>
              Mud. carteira: <strong className="text-[#202124]">{formatNumber(result.stats.comMudancaCarteira)}</strong>
            </div>
          </div>

          {/* TAB 1: Full Required Table */}
          {tab === 'tabela' && (
            <div className="space-y-3">
              {/* Filter bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 rounded-lg border border-[#E5E7EB] bg-white p-3.5">
                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Buscar código, endereço, cidade, CEP ou executivo..."
                    className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-9 pr-3 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filtrar por tipo de movimentação"
                  className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] cursor-pointer"
                >
                  <option value="">Todos os tipos ({formatNumber(result.rows.length)})</option>
                  {MOVEMENT_CLASSIFICATIONS.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
                <select
                  value={execFilter}
                  onChange={(e) => {
                    setExecFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filtrar por executivo"
                  className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] cursor-pointer"
                >
                  <option value="">Todos os executivos</option>
                  {result.executivesList.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
                <select
                  value={cartFilter}
                  onChange={(e) => {
                    setCartFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filtrar por carteira"
                  className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] cursor-pointer"
                >
                  <option value="">Todas as carteiras</option>
                  {carteiraOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                      <tr>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Código do imóvel</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Endereço completo</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Cidade</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">CEP</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Executivo anterior</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Carteira anterior</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Coordenador anterior</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Executivo atual</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Carteira atual</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Coordenador atual</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Tipo de movimentação</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Período anterior</th>
                        <th className="px-3 py-2.5 font-medium whitespace-nowrap">Período atual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {pageRows.map((row) => (
                        <tr
                          key={row.id}
                          onClick={() => {
                            const ref = row.targetRecord || row.baseRecord;
                            if (ref) openRecordDrawer(ref);
                          }}
                          className="hover:bg-[#F9FAFB] cursor-pointer"
                        >
                          <td className="px-3 py-2 font-mono font-medium text-[#202124] whitespace-nowrap">
                            {row.codigoImovel}
                          </td>
                          <td className="px-3 py-2 text-[#374151] max-w-[240px] truncate" title={row.enderecoCompleto}>
                            {row.enderecoCompleto || '—'}
                            {row.addressChangedSameId && (
                              <span className="ml-1.5 text-[10px] font-medium text-[#B45309]">
                                (end. alterado)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#374151] whitespace-nowrap">
                            {row.cidade || '—'}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#6B7280] whitespace-nowrap">
                            {row.cep || '—'}
                          </td>
                          <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">
                            {row.executivoAnterior}
                          </td>
                          <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">
                            {row.carteiraAnterior}
                          </td>
                          <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">
                            {row.coordenadorAnterior}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#202124] whitespace-nowrap">
                            {row.executivoAtual}
                          </td>
                          <td className="px-3 py-2 text-[#374151] whitespace-nowrap">
                            {row.carteiraAtual}
                          </td>
                          <td className="px-3 py-2 text-[#374151] whitespace-nowrap">
                            {row.coordenadorAtual}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={CLASS_STYLE[row.classification]}>
                              {row.classification}
                            </span>
                            {row.hasDivergenceFlag && row.classification !== 'DIVERGENTE' && (
                              <span className="ml-1 text-[10px] text-[#B45309]">· div.</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">
                            {row.periodoAnterior}
                          </td>
                          <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">
                            {row.periodoAtual}
                          </td>
                        </tr>
                      ))}
                      {pageRows.length === 0 && (
                        <tr>
                          <td colSpan={13} className="px-4 py-10 text-center text-[13px] text-[#6B7280]">
                            Nenhum registro encontrado para os filtros aplicados.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[12px] text-[#6B7280]">
                  <div className="flex items-center gap-2 tabular-nums">
                    <span>
                      Página <strong className="text-[#202124]">{safePage}</strong> de{' '}
                      <strong className="text-[#202124]">{formatNumber(totalPages)}</strong> ·{' '}
                      {formatNumber(filteredRows.length)} registros
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(1);
                      }}
                      className="ml-2 h-7 rounded border border-[#E5E7EB] bg-white px-1.5 text-[12px] text-[#202124]"
                    >
                      <option value={50}>50 / pág.</option>
                      <option value={100}>100 / pág.</option>
                      <option value={250}>250 / pág.</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                      className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 text-[#202124] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Anterior
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage >= totalPages}
                      className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 text-[#202124] disabled:opacity-40 cursor-pointer"
                    >
                      Próxima
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Executive Flow Tracking */}
          {tab === 'executivo' && activeTracking && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-white p-4">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Selecionar executivo para rastreamento
                  </label>
                  <select
                    value={activeExecKey}
                    onChange={(e) => setSelectedExec(e.target.value)}
                    className="h-9 min-w-[260px] rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] font-medium text-[#202124] cursor-pointer"
                  >
                    {result.executivesList.map((exec) => {
                      const t = result.trackingByExecutive[exec];
                      return (
                        <option key={exec} value={exec}>
                          {exec} (+{t.recebidosTotal} / -{t.entreguesTotal})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-6 text-right">
                  <div>
                    <div className="text-[11px] text-[#6B7280]">Recebeu</div>
                    <div className="font-mono text-[20px] font-semibold text-[#15803D] tabular-nums">
                      +{formatNumber(activeTracking.recebidosTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6B7280]">Entregou</div>
                    <div className="font-mono text-[20px] font-semibold text-[#E60000] tabular-nums">
                      -{formatNumber(activeTracking.entreguesTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6B7280]">Manteve</div>
                    <div className="font-mono text-[20px] font-semibold text-[#202124] tabular-nums">
                      {formatNumber(activeTracking.mantidos)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Origins & Destinations breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
                  <div className="border-b border-[#E5E7EB] px-4 py-3">
                    <h3 className="text-[14px] font-semibold text-[#202124]">
                      De quais executivos recebeu ({formatNumber(activeTracking.recebidosDeTransferencia + activeTracking.recebidosAtribuidos)})
                    </h3>
                    <p className="text-[11px] text-[#6B7280]">
                      Além de {formatNumber(activeTracking.recebidosNovos)} novos registros sem origem anterior
                    </p>
                  </div>
                  {activeTracking.origens.length > 0 ? (
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-[#F9FAFB] text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2 font-medium">Executivo de origem</th>
                          <th className="px-4 py-2 font-medium text-right">Imóveis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {activeTracking.origens.map((o) => (
                          <tr
                            key={o.executive}
                            onClick={() =>
                              setMatrixSelection({
                                label: `Recebidos por ${activeTracking.executive} vindos de ${o.executive}`,
                                records: o.records,
                              })
                            }
                            className="hover:bg-[#F9FAFB] cursor-pointer"
                          >
                            <td className="px-4 py-2 font-medium text-[#202124]">{o.executive}</td>
                            <td className="px-4 py-2 text-right font-mono font-semibold text-[#15803D] tabular-nums">
                              +{formatNumber(o.count)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="px-4 py-8 text-center text-[12px] text-[#6B7280]">
                      Nenhum imóvel recebido por transferência ou atribuição.
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
                  <div className="border-b border-[#E5E7EB] px-4 py-3">
                    <h3 className="text-[14px] font-semibold text-[#202124]">
                      Para quais executivos transferiu ({formatNumber(activeTracking.entreguesPorTransferencia + activeTracking.entreguesDesocupados)})
                    </h3>
                    <p className="text-[11px] text-[#6B7280]">
                      Além de {formatNumber(activeTracking.entreguesRemovidos)} removidos da base atual
                    </p>
                  </div>
                  {activeTracking.destinos.length > 0 ? (
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-[#F9FAFB] text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2 font-medium">Executivo de destino</th>
                          <th className="px-4 py-2 font-medium text-right">Imóveis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {activeTracking.destinos.map((d) => (
                          <tr
                            key={d.executive}
                            onClick={() =>
                              setMatrixSelection({
                                label: `Transferidos de ${activeTracking.executive} para ${d.executive}`,
                                records: d.records,
                              })
                            }
                            className="hover:bg-[#F9FAFB] cursor-pointer"
                          >
                            <td className="px-4 py-2 font-medium text-[#202124]">{d.executive}</td>
                            <td className="px-4 py-2 text-right font-mono font-semibold text-[#E60000] tabular-nums">
                              -{formatNumber(d.count)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="px-4 py-8 text-center text-[12px] text-[#6B7280]">
                      Nenhum imóvel transferido para outro executivo ou desocupado.
                    </div>
                  )}
                </div>
              </div>

              {/* Detailed records list for selected executive */}
              <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
                <div className="flex flex-wrap items-center gap-1 border-b border-[#E5E7EB] px-4 py-3">
                  <button
                    onClick={() => setExecSubView('recebidos')}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium cursor-pointer ${
                      execSubView === 'recebidos' ? 'bg-[#202124] text-white' : 'text-[#6B7280] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    Recebidos ({formatNumber(activeTracking.recebidosTotal)})
                  </button>
                  <button
                    onClick={() => setExecSubView('entregues')}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium cursor-pointer ${
                      execSubView === 'entregues' ? 'bg-[#202124] text-white' : 'text-[#6B7280] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    Entregues ({formatNumber(activeTracking.entreguesTotal)})
                  </button>
                  <button
                    onClick={() => setExecSubView('mantidos')}
                    className={`rounded-md px-3 py-1.5 text-[12px] font-medium cursor-pointer ${
                      execSubView === 'mantidos' ? 'bg-[#202124] text-white' : 'text-[#6B7280] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    Mantidos ({formatNumber(activeTracking.mantidos)})
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left text-[12px]">
                    <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-2 font-medium">Código</th>
                        <th className="px-4 py-2 font-medium">Endereço</th>
                        <th className="px-4 py-2 font-medium">Cidade</th>
                        <th className="px-4 py-2 font-medium">De → Para</th>
                        <th className="px-4 py-2 font-medium">Tipo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {(execSubView === 'recebidos'
                        ? activeTracking.recebidosRecords
                        : execSubView === 'entregues'
                        ? activeTracking.entreguesRecords
                        : activeTracking.mantidosRecords
                      )
                        .slice(0, 150)
                        .map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => {
                              const ref = r.targetRecord || r.baseRecord;
                              if (ref) openRecordDrawer(ref);
                            }}
                            className="hover:bg-[#F9FAFB] cursor-pointer"
                          >
                            <td className="px-4 py-2 font-mono font-medium text-[#202124] whitespace-nowrap">
                              {r.codigoImovel}
                            </td>
                            <td className="px-4 py-2 text-[#374151] max-w-[260px] truncate">
                              {r.enderecoCompleto || '—'}
                            </td>
                            <td className="px-4 py-2 text-[#6B7280] whitespace-nowrap">
                              {r.cidade || '—'}
                            </td>
                            <td className="px-4 py-2 text-[#374151] whitespace-nowrap">
                              {r.executivoAnterior} → {r.executivoAtual}
                            </td>
                            <td className={`px-4 py-2 whitespace-nowrap ${CLASS_STYLE[r.classification]}`}>
                              {r.classification}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Interactive Origin × Destination Transfer Matrix */}
          {tab === 'matriz' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white px-4 py-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#202124]">
                    Matriz de transferências (Origem × Destino)
                  </h3>
                  <p className="text-[12px] text-[#6B7280]">
                    Linhas = executivo de origem · Colunas = executivo de destino. Clique em qualquer número para visualizar os imóveis correspondentes.
                  </p>
                </div>
                {result.matrix.origins.length > 15 && (
                  <select
                    value={matrixLimit}
                    onChange={(e) => setMatrixLimit(Number(e.target.value))}
                    className="h-8 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12px] text-[#202124] cursor-pointer"
                  >
                    <option value={15}>Top 15 executivos</option>
                    <option value={30}>Top 30 executivos</option>
                    <option value={200}>Todos ({result.matrix.origins.length})</option>
                  </select>
                )}
              </div>

              {result.matrix.grandTotal > 0 ? (
                <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB]">
                          <th className="sticky left-0 z-10 bg-[#F9FAFB] px-3 py-2.5 font-semibold text-[#202124] border-r border-[#E5E7EB] min-w-[180px]">
                            Origem \ Destino
                          </th>
                          {visibleDests.map((dest) => (
                            <th
                              key={dest}
                              className="px-2 py-2.5 font-medium text-[#374151] text-center min-w-[96px] max-w-[120px] truncate border-r border-[#F3F4F6]"
                              title={dest}
                            >
                              {dest.split(' ').slice(0, 2).join(' ')}
                            </th>
                          ))}
                          <th className="px-3 py-2.5 font-semibold text-[#202124] text-right bg-[#F3F4F6] whitespace-nowrap">
                            Total entregue
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {visibleOrigins.map((from) => (
                          <tr key={from} className="hover:bg-[#FAFAFA]">
                            <th
                              className="sticky left-0 z-10 bg-white px-3 py-2 font-medium text-[#202124] border-r border-[#E5E7EB] truncate max-w-[200px]"
                              title={from}
                            >
                              {from}
                            </th>
                            {visibleDests.map((to) => {
                              const cellRecs = result.matrix.cells[from]?.[to] ?? [];
                              const count = cellRecs.length;
                              const intensity = count > 0 ? Math.min(0.85, 0.14 + (count / maxMatrixCell) * 0.7) : 0;
                              return (
                                <td
                                  key={to}
                                  className="px-2 py-2 text-center border-r border-[#F3F4F6]"
                                >
                                  {count > 0 ? (
                                    <button
                                      onClick={() =>
                                        setMatrixSelection({
                                          label: `Transferidos de ${from} → ${to}`,
                                          records: cellRecs,
                                        })
                                      }
                                      style={{
                                        backgroundColor: `rgba(230, 0, 0, ${intensity})`,
                                        color: intensity > 0.45 ? '#FFFFFF' : '#7F1D1D',
                                      }}
                                      className="inline-flex min-w-[34px] items-center justify-center rounded px-1.5 py-0.5 font-mono font-semibold tabular-nums transition-transform hover:scale-105 cursor-pointer"
                                      title={`${from} → ${to}: ${count} imóveis`}
                                    >
                                      {formatNumber(count)}
                                    </button>
                                  ) : (
                                    <span className="text-[#E5E7EB]">·</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-3 py-2 text-right font-mono font-semibold text-[#202124] bg-[#F9FAFB] tabular-nums">
                              {formatNumber(result.matrix.rowTotals[from] ?? 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#F3F4F6] border-t border-[#E5E7EB]">
                          <th className="sticky left-0 z-10 bg-[#F3F4F6] px-3 py-2.5 font-semibold text-[#202124] border-r border-[#E5E7EB]">
                            Total recebido
                          </th>
                          {visibleDests.map((dest) => (
                            <td
                              key={dest}
                              className="px-2 py-2.5 text-center font-mono font-semibold text-[#202124] tabular-nums border-r border-[#E5E7EB]"
                            >
                              {formatNumber(result.matrix.colTotals[dest] ?? 0)}
                            </td>
                          ))}
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-[#E60000] tabular-nums">
                            {formatNumber(result.matrix.grandTotal)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-[#E5E7EB] bg-white p-10 text-center text-[13px] text-[#6B7280]">
                  Nenhuma transferência entre executivos distintos foi identificada entre {result.equivalence.basePeriodLabel} e {result.equivalence.targetPeriodLabel}.
                </div>
              )}
            </div>
          )}

          {/* Shared Drill-down Modal/Panel when user clicks any Matrix Cell or Origin/Dest Row */}
          {matrixSelection && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                className="fixed inset-0 bg-black/35"
                onClick={() => setMatrixSelection(null)}
                aria-hidden="true"
              />
              <div className="relative z-10 flex max-h-[82vh] w-full max-w-4xl flex-col rounded-xl border border-[#E5E7EB] bg-white shadow-2xl">
                <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] px-6 py-4">
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#202124]">
                      {matrixSelection.label}
                    </h3>
                    <p className="mt-0.5 text-[12px] text-[#6B7280] tabular-nums">
                      {formatNumber(matrixSelection.records.length)}{' '}
                      {matrixSelection.records.length === 1 ? 'imóvel correspondente' : 'imóveis correspondentes'}
                    </p>
                  </div>
                  <button
                    onClick={() => setMatrixSelection(null)}
                    className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F5F6F8] cursor-pointer"
                    aria-label="Fechar detalhamento"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Código</th>
                        <th className="px-4 py-2.5 font-medium">Endereço completo</th>
                        <th className="px-4 py-2.5 font-medium">Cidade</th>
                        <th className="px-4 py-2.5 font-medium">CEP</th>
                        <th className="px-4 py-2.5 font-medium">Carteira (Ant. → Atual)</th>
                        <th className="px-4 py-2.5 font-medium">Tipo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {matrixSelection.records.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => {
                            const ref = r.targetRecord || r.baseRecord;
                            if (ref) openRecordDrawer(ref);
                          }}
                          className="hover:bg-[#F9FAFB] cursor-pointer"
                        >
                          <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                            {r.codigoImovel}
                          </td>
                          <td className="px-4 py-2.5 text-[#374151]">
                            {r.enderecoCompleto || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                            {r.cidade || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#6B7280] whitespace-nowrap">
                            {r.cep || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-[#374151] whitespace-nowrap">
                            {r.carteiraAnterior} → {r.carteiraAtual}
                          </td>
                          <td className={`px-4 py-2.5 whitespace-nowrap ${CLASS_STYLE[r.classification]}`}>
                            {r.classification}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] px-6 py-3">
                  <button
                    onClick={() =>
                      downloadXlsx(
                        [
                          {
                            name: 'Detalhe',
                            rows: matrixSelection.records.map((r) => ({
                              CODIGO: r.codigoImovel,
                              ENDERECO: r.enderecoCompleto,
                              CIDADE: r.cidade,
                              CEP: r.cep,
                              EXEC_ANTERIOR: r.executivoAnterior,
                              CARTEIRA_ANTERIOR: r.carteiraAnterior,
                              EXEC_ATUAL: r.executivoAtual,
                              CARTEIRA_ATUAL: r.carteiraAtual,
                              TIPO: r.classification,
                            })),
                          },
                        ],
                        'transferencias_selecionadas.xlsx'
                      )
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exportar esta seleção
                  </button>
                  <button
                    onClick={() => setMatrixSelection(null)}
                    className="h-8 rounded-md bg-[#202124] px-4 text-[12px] font-medium text-white cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
