import { Fragment, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpDown,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { NormalizedRecord } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';
import {
  CommercialFieldConfig,
  computeCommercialPerformance,
  ConversionMode,
  detectCommercialFields,
  loadSavedPerformanceConfig,
  PerformanceEntityRow,
  PerformanceFilters,
  savePerformanceConfig,
  TotalCondominiosMode,
} from '../../engine/commercialPerformanceEngine';
import { EmptyDataState } from '../shared/EmptyDataState';
import { formatNumber, formatPercent } from '../../utils/formatters';
import {
  exportPerformanceExcel,
  exportPerformanceExecutivePdf,
} from '../../utils/performanceExport';

const DEFAULT_PERF_FILTERS: PerformanceFilters = {
  coordenador: '',
  executivo: '',
  cidade: '',
  carteira: '',
  canal: '',
  indicador: 'conversao',
};

const YELLOW_LINE = '#CA8A04';
const CLARO_RED = '#E60000';
const GRAPHITE = '#202124';
const MUTED_BAR = '#6B7280';

function getSortMetricValue(row: PerformanceEntityRow, indicador: string): number {
  if (indicador === 'conversao') return row.conversaoPct ?? -1;
  if (indicador === 'totalCondominios') return row.totalCondominios;
  if (indicador === 'condominiosComVenda') return row.condominiosComVenda;
  if (indicador === 'qtdVendas') return row.qtdVendas;
  if (indicador.startsWith('extra:')) {
    const col = indicador.slice(6);
    return row.extraMetrics[col] ?? 0;
  }
  return row.totalCondominios;
}

export function CommercialPerformanceModule() {
  const {
    batches,
    activeBatchId,
    setActiveBatchId,
    activeBatch,
    activeRecords,
    openRecordDrawer,
    openExecutiveProfile,
  } = useTerritory();

  const catalog = useMemo(
    () => detectCommercialFields(activeBatch, activeRecords),
    [activeBatch, activeRecords]
  );

  const [configOverrides, setConfigOverrides] = useState<Record<string, CommercialFieldConfig>>({});
  const effectiveConfig: CommercialFieldConfig = useMemo(() => {
    const batchKey = activeBatch?.id ?? 'none';
    if (configOverrides[batchKey]) return configOverrides[batchKey];
    const saved = loadSavedPerformanceConfig(activeBatch);
    if (saved) return saved;
    return catalog.autoConfig;
  }, [activeBatch, configOverrides, catalog.autoConfig]);

  const [filters, setFilters] = useState<PerformanceFilters>(DEFAULT_PERF_FILTERS);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [draftConfig, setDraftConfig] = useState<CommercialFieldConfig | null>(null);
  const [showReportMenu, setShowReportMenu] = useState(false);

  // Interactive chart legend series toggles
  const [visibleSeries, setVisibleSeries] = useState({
    totalCondominios: true,
    condominiosComVenda: true,
    qtdVendas: true,
    conversao: true,
  });

  // Sort & slice controls
  const [coordSort, setCoordSort] = useState<'desc' | 'asc' | 'name'>('desc');
  const [execViewMode, setExecViewMode] = useState<'top10' | 'bottom10' | 'all'>('top10');
  const [showSubtotals, setShowSubtotals] = useState(true);
  const [matrixSortKey, setMatrixSortKey] = useState<string>('totalCondominios');
  const [matrixSortDir, setMatrixSortDir] = useState<'desc' | 'asc'>('desc');

  // Drill-down states
  const [recordDrilldown, setRecordDrilldown] = useState<{
    title: string;
    subtitle: string;
    records: NormalizedRecord[];
  } | null>(null);

  const [selectedExecPanel, setSelectedExecPanel] = useState<PerformanceEntityRow | null>(null);

  const perf = useMemo(
    () => computeCommercialPerformance(activeRecords, effectiveConfig, filters),
    [activeRecords, effectiveConfig, filters]
  );

  const activeIndicatorKey = useMemo(() => {
    if (filters.indicador === 'conversao' && !perf.hasConversionMetric) {
      return 'totalCondominios';
    }
    if (filters.indicador === 'condominiosComVenda' && !perf.hasCondominiosVendaMetric) {
      return 'totalCondominios';
    }
    if (filters.indicador === 'qtdVendas' && !perf.hasQtdVendasMetric) {
      return 'totalCondominios';
    }
    return filters.indicador;
  }, [filters.indicador, perf.hasConversionMetric, perf.hasCondominiosVendaMetric, perf.hasQtdVendasMetric]);

  const sortedCoordinators = useMemo(() => {
    const list = [...perf.byCoordinator];
    list.sort((a, b) => {
      if (coordSort === 'name') return a.coordenador.localeCompare(b.coordenador, 'pt-BR');
      const va = getSortMetricValue(a, activeIndicatorKey);
      const vb = getSortMetricValue(b, activeIndicatorKey);
      return coordSort === 'desc' ? vb - va : va - vb;
    });
    return list;
  }, [perf.byCoordinator, coordSort, activeIndicatorKey]);

  const sortedExecutivesFull = useMemo(() => {
    const list = [...perf.byExecutive];
    list.sort((a, b) => {
      const va = getSortMetricValue(a, activeIndicatorKey);
      const vb = getSortMetricValue(b, activeIndicatorKey);
      return vb - va;
    });
    return list;
  }, [perf.byExecutive, activeIndicatorKey]);

  const visibleExecutives = useMemo(() => {
    if (execViewMode === 'top10') return sortedExecutivesFull.slice(0, 10);
    if (execViewMode === 'bottom10') {
      return [...sortedExecutivesFull].reverse().slice(0, 10);
    }
    return sortedExecutivesFull.slice(0, 30);
  }, [sortedExecutivesFull, execViewMode]);

  const sortedMatrixRows = useMemo(() => {
    const list = [...perf.matrixRows];
    list.sort((a, b) => {
      const mult = matrixSortDir === 'desc' ? -1 : 1;
      if (matrixSortKey === 'coordenador') return a.coordenador.localeCompare(b.coordenador, 'pt-BR') * -mult;
      if (matrixSortKey === 'executivo') return a.executivo.localeCompare(b.executivo, 'pt-BR') * -mult;
      if (matrixSortKey === 'carteira') return a.carteira.localeCompare(b.carteira, 'pt-BR') * -mult;
      return (getSortMetricValue(a, matrixSortKey) - getSortMetricValue(b, matrixSortKey)) * mult;
    });
    return list;
  }, [perf.matrixRows, matrixSortKey, matrixSortDir]);

  if (batches.length === 0 || !activeBatch) {
    return <EmptyDataState />;
  }

  const filterSummary = [
    filters.coordenador ? `Coord.: ${filters.coordenador}` : '',
    filters.executivo ? `Exec.: ${filters.executivo}` : '',
    filters.cidade ? `Cidade: ${filters.cidade}` : '',
    filters.carteira ? `Carteira: ${filters.carteira}` : '',
    filters.canal ? `Canal: ${filters.canal}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const hasActiveFilters = Boolean(filterSummary);

  const toggleSeries = (key: keyof typeof visibleSeries) => {
    setVisibleSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleMatrixSort = (key: string) => {
    if (matrixSortKey === key) {
      setMatrixSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setMatrixSortKey(key);
      setMatrixSortDir(key === 'coordenador' || key === 'executivo' || key === 'carteira' ? 'asc' : 'desc');
    }
  };

  const openFieldConfig = () => {
    setDraftConfig({
      ...effectiveConfig,
      extraMetricCols: [...effectiveConfig.extraMetricCols],
    });
    setShowConfigModal(true);
  };

  const handleSaveFieldConfig = () => {
    if (!draftConfig || !activeBatch) return;
    const finalized: CommercialFieldConfig = {
      ...draftConfig,
      configuredManually: true,
    };
    savePerformanceConfig(activeBatch, finalized);
    setConfigOverrides((prev) => ({ ...prev, [activeBatch.id]: finalized }));
    setShowConfigModal(false);
  };

  const coordChartData = sortedCoordinators.slice(0, 16).map((c) => ({
    ...c,
    shortLabel: c.coordenador.length > 16 ? `${c.coordenador.slice(0, 16)}…` : c.coordenador,
    pctLabel: c.conversaoPct !== null ? `${c.conversaoPct.toFixed(1)}%` : '',
  }));

  const execChartData = visibleExecutives.map((e) => ({
    ...e,
    shortLabel: e.executivo.length > 15 ? `${e.executivo.slice(0, 15)}…` : e.executivo,
    pctLabel: e.conversaoPct !== null ? `${e.conversaoPct.toFixed(1)}%` : '',
  }));

  const renderInteractiveLegend = () => (
    <div className="flex flex-wrap items-center gap-3 text-[12px]">
      <button
        onClick={() => toggleSeries('totalCondominios')}
        className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
          visibleSeries.totalCondominios ? 'opacity-100' : 'opacity-40 line-through'
        }`}
      >
        <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: GRAPHITE }} />
        <span className="text-[#374151]">Total de condomínios</span>
      </button>
      {perf.hasCondominiosVendaMetric && (
        <button
          onClick={() => toggleSeries('condominiosComVenda')}
          className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
            visibleSeries.condominiosComVenda ? 'opacity-100' : 'opacity-40 line-through'
          }`}
        >
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: CLARO_RED }} />
          <span className="text-[#374151]">Condomínios c/ venda</span>
        </button>
      )}
      {perf.hasQtdVendasMetric && (
        <button
          onClick={() => toggleSeries('qtdVendas')}
          className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
            visibleSeries.qtdVendas ? 'opacity-100' : 'opacity-40 line-through'
          }`}
        >
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: MUTED_BAR }} />
          <span className="text-[#374151]">Qtd. de vendas</span>
        </button>
      )}
      {perf.hasConversionMetric && (
        <button
          onClick={() => toggleSeries('conversao')}
          className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
            visibleSeries.conversao ? 'opacity-100' : 'opacity-40 line-through'
          }`}
        >
          <span className="h-0.5 w-4 rounded" style={{ backgroundColor: YELLOW_LINE }} />
          <span className="text-[#374151]">Conversão (%)</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Action Bar: Field Association + Generate Executive Report */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280]">
          <Info className="h-4 w-4 text-[#E60000] shrink-0" />
          <span>{perf.formulaDescription}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openFieldConfig}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Configurar campos comerciais
          </button>

          <div className="relative">
            <button
              onClick={() => setShowReportMenu((s) => !s)}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[#E60000] px-4 text-[12px] font-semibold text-white hover:bg-[#B80000] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Gerar Relatório Executivo
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {showReportMenu && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowReportMenu(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 z-30 mt-1.5 w-60 rounded-lg border border-[#E5E7EB] bg-white p-1.5 shadow-lg">
                  <button
                    onClick={() => {
                      setShowReportMenu(false);
                      exportPerformanceExecutivePdf(
                        perf,
                        sortedCoordinators,
                        sortedExecutivesFull,
                        activeBatch.periodLabel,
                        filterSummary
                      );
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
                  >
                    <FileText className="h-4 w-4 text-[#E60000]" />
                    <div>
                      <div className="font-medium">Relatório em PDF</div>
                      <div className="text-[11px] text-[#6B7280]">Gráficos, rankings e matriz</div>
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      setShowReportMenu(false);
                      exportPerformanceExcel(perf, activeBatch.periodLabel, filterSummary);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-[#15803D]" />
                    <div>
                      <div className="font-medium">Relatório em Excel (.xlsx)</div>
                      <div className="text-[11px] text-[#6B7280]">4 abas com fórmulas e dados</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Notice when no sales columns detected yet */}
      {!perf.hasCondominiosVendaMetric && !perf.hasQtdVendasMetric && !perf.hasConversionMetric && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong>Nenhuma coluna comercial de vendas ou conversão foi identificada automaticamente</strong> na planilha <span className="font-mono">{activeBatch.fileName}</span>. Os gráficos exibem atualmente apenas os volumes reais de condomínios/imóveis — nenhum dado foi inventado.
          </div>
          <button
            onClick={openFieldConfig}
            className="rounded-md bg-amber-900 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-amber-950 whitespace-nowrap cursor-pointer"
          >
            Associar colunas agora
          </button>
        </div>
      )}

      {/* 7 General Filters */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Período</label>
            <select
              value={activeBatchId ?? ''}
              onChange={(e) => {
                setActiveBatchId(e.target.value);
                setFilters(DEFAULT_PERF_FILTERS);
              }}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.periodLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Coordenador</label>
            <select
              value={filters.coordenador}
              onChange={(e) => setFilters((f) => ({ ...f, coordenador: e.target.value, executivo: '' }))}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              <option value="">Todos</option>
              {perf.filterOptions.coordenadores.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Executivo</label>
            <select
              value={filters.executivo}
              onChange={(e) => setFilters((f) => ({ ...f, executivo: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              <option value="">Todos</option>
              {perf.filterOptions.executivos.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Cidade</label>
            <select
              value={filters.cidade}
              onChange={(e) => setFilters((f) => ({ ...f, cidade: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              <option value="">Todas</option>
              {perf.filterOptions.cidades.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Carteira</label>
            <select
              value={filters.carteira}
              onChange={(e) => setFilters((f) => ({ ...f, carteira: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              <option value="">Todas</option>
              {perf.filterOptions.carteiras.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Canal</label>
            <select
              value={filters.canal}
              onChange={(e) => setFilters((f) => ({ ...f, canal: e.target.value }))}
              disabled={!effectiveConfig.canalCol}
              title={!effectiveConfig.canalCol ? 'Associe uma coluna de Canal em Configurar campos' : undefined}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] disabled:opacity-50 cursor-pointer"
            >
              <option value="">{effectiveConfig.canalCol ? 'Todos' : 'Não mapeado'}</option>
              {perf.filterOptions.canais.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-[#6B7280] mb-1">Indicador (ordenação)</label>
            <select
              value={activeIndicatorKey}
              onChange={(e) => setFilters((f) => ({ ...f, indicador: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              <option value="conversao">Conversão (%)</option>
              <option value="totalCondominios">Total de condomínios</option>
              <option value="condominiosComVenda">Condomínios c/ venda</option>
              <option value="qtdVendas">Qtd. de vendas</option>
              {effectiveConfig.extraMetricCols.map((col) => (
                <option key={col} value={`extra:${col}`}>
                  {col}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-2.5 flex items-center justify-between border-t border-[#F3F4F6] pt-2 text-[12px] text-[#6B7280]">
            <span>Filtros ativos: <strong className="text-[#202124]">{filterSummary}</strong></span>
            <button
              onClick={() => setFilters(DEFAULT_PERF_FILTERS)}
              className="inline-flex items-center gap-1 font-medium text-[#E60000] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5">
        <button
          onClick={() =>
            setRecordDrilldown({
              title: 'Total de condomínios / imóveis',
              subtitle: `${activeBatch.periodLabel} · ${filterSummary || 'Base completa'}`,
              records: activeRecords.filter((r) => {
                if (filters.coordenador && (r.coordenador || 'Sem coordenador') !== filters.coordenador) return false;
                if (filters.executivo && (r.isUnassigned ? 'Sem responsável' : r.executivo) !== filters.executivo) return false;
                if (filters.cidade && r.cidade !== filters.cidade) return false;
                if (filters.carteira && (r.carteira || 'Sem carteira') !== filters.carteira) return false;
                return true;
              }),
            })
          }
          className="rounded-lg border border-[#E5E7EB] bg-white p-4 text-left hover:border-[#D1D5DB] cursor-pointer"
        >
          <div className="text-[12px] font-medium text-[#6B7280]">Total de condomínios</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-[#202124] tabular-nums">
            {formatNumber(perf.totals.totalCondominios)}
          </div>
          <div className="text-[11px] text-[#6B7280] tabular-nums">
            {formatNumber(perf.totals.recordsCount)} registros na planilha
          </div>
        </button>

        <button
          onClick={() =>
            perf.hasCondominiosVendaMetric &&
            setRecordDrilldown({
              title: 'Condomínios com venda',
              subtitle: `Registros que compõem o indicador em ${activeBatch.periodLabel}`,
              records: perf.byCoordinator.flatMap((c) => c.saleRecords),
            })
          }
          className="rounded-lg border border-[#E5E7EB] bg-white p-4 text-left hover:border-[#D1D5DB] cursor-pointer"
        >
          <div className="text-[12px] font-medium text-[#6B7280]">Condomínios com venda</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-[#E60000] tabular-nums">
            {perf.hasCondominiosVendaMetric ? formatNumber(perf.totals.condominiosComVenda) : '—'}
          </div>
          <div className="text-[11px] text-[#6B7280] truncate">
            {effectiveConfig.condominiosComVendaCol || (effectiveConfig.qtdVendasCol ? `Derivado de ${effectiveConfig.qtdVendasCol} > 0` : 'Não associado')}
          </div>
        </button>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Quantidade de vendas</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-[#202124] tabular-nums">
            {perf.hasQtdVendasMetric ? formatNumber(perf.totals.qtdVendas) : '—'}
          </div>
          <div className="text-[11px] text-[#6B7280] truncate">
            {effectiveConfig.qtdVendasCol ? `Coluna: ${effectiveConfig.qtdVendasCol}` : 'Não associado'}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Conversão (%)</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-[#CA8A04] tabular-nums">
            {perf.totals.conversaoPct !== null ? formatPercent(perf.totals.conversaoPct) : '—'}
          </div>
          <div className="text-[11px] text-[#6B7280]">Calculado sobre base real</div>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Coordenadores / Exec.</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-[#202124] tabular-nums">
            {formatNumber(perf.byCoordinator.length)}{' '}
            <span className="text-[16px] text-[#6B7280]">/ {formatNumber(perf.byExecutive.length)}</span>
          </div>
          <div className="text-[11px] text-[#6B7280]">Nos filtros aplicados</div>
        </div>
      </section>

      {/* GRAPH 1: Visão por Coordenador (ComposedChart) */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#F3F4F6]">
          <div>
            <h2 className="text-[15px] font-semibold text-[#202124]">
              Visão por Coordenador
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Colunas agrupadas (volumes) + linha amarela (% conversão). Clique em um coordenador para filtrar seus executivos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {renderInteractiveLegend()}
            <select
              value={coordSort}
              onChange={(e) => setCoordSort(e.target.value as 'desc' | 'asc' | 'name')}
              className="h-8 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2 text-[12px] text-[#202124] cursor-pointer"
            >
              <option value="desc">Maiores primeiro</option>
              <option value="asc">Menores primeiro</option>
              <option value="name">Ordem alfabética</option>
            </select>
          </div>
        </div>

        <div className="mt-4 h-[330px] w-full">
          {coordChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={coordChartData}
                margin={{ top: 26, right: 20, left: 4, bottom: 42 }}
                onClick={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                  if (idx >= 0 && coordChartData[idx]) {
                    const clicked = coordChartData[idx].coordenador;
                    setFilters((f) => ({
                      ...f,
                      coordenador: f.coordenador === clicked ? '' : clicked,
                      executivo: '',
                    }));
                  }
                }}
                className="cursor-pointer"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#202124' }}
                  angle={-22}
                  textAnchor="end"
                  interval={0}
                  height={62}
                />
                <YAxis yAxisId="qty" tick={{ fontSize: 11, fill: '#6B7280' }} />
                {perf.hasConversionMetric && (
                  <YAxis
                    yAxisId="pct"
                    orientation="right"
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: YELLOW_LINE }}
                  />
                )}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as PerformanceEntityRow;
                    return (
                      <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-lg text-[12px] space-y-1">
                        <div className="font-semibold text-[#202124]">{row.coordenador}</div>
                        <div className="text-[#374151] tabular-nums">
                          Total de condomínios: <strong>{formatNumber(row.totalCondominios)}</strong>
                        </div>
                        {perf.hasCondominiosVendaMetric && (
                          <div className="text-[#E60000] tabular-nums">
                            Condomínios c/ venda: <strong>{formatNumber(row.condominiosComVenda)}</strong>
                          </div>
                        )}
                        {perf.hasQtdVendasMetric && (
                          <div className="text-[#374151] tabular-nums">
                            Qtd. de vendas: <strong>{formatNumber(row.qtdVendas)}</strong>
                          </div>
                        )}
                        {row.conversaoPct !== null && (
                          <div className="text-[#CA8A04] tabular-nums font-semibold">
                            Conversão: {formatPercent(row.conversaoPct)}
                          </div>
                        )}
                        <div className="pt-1 border-t border-[#F3F4F6] text-[10px] text-[#6B7280]">
                          Clique para filtrar executivos deste coordenador
                        </div>
                      </div>
                    );
                  }}
                />
                {visibleSeries.totalCondominios && (
                  <Bar
                    yAxisId="qty"
                    dataKey="totalCondominios"
                    name="Total de condomínios"
                    fill={GRAPHITE}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={30}
                  >
                    <LabelList
                      dataKey="totalCondominios"
                      position="top"
                      formatter={(v: unknown) => formatNumber(Number(v))}
                      style={{ fontSize: 10, fill: '#202124', fontWeight: 500 }}
                    />
                  </Bar>
                )}
                {perf.hasCondominiosVendaMetric && visibleSeries.condominiosComVenda && (
                  <Bar
                    yAxisId="qty"
                    dataKey="condominiosComVenda"
                    name="Condomínios c/ venda"
                    fill={CLARO_RED}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={30}
                  >
                    <LabelList
                      dataKey="condominiosComVenda"
                      position="top"
                      formatter={(v: unknown) => formatNumber(Number(v))}
                      style={{ fontSize: 10, fill: CLARO_RED, fontWeight: 600 }}
                    />
                  </Bar>
                )}
                {perf.hasQtdVendasMetric && visibleSeries.qtdVendas && (
                  <Bar
                    yAxisId="qty"
                    dataKey="qtdVendas"
                    name="Qtd. de vendas"
                    fill={MUTED_BAR}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                )}
                {perf.hasConversionMetric && visibleSeries.conversao && (
                  <Line
                    yAxisId="pct"
                    type="monotone"
                    dataKey="conversaoPct"
                    name="Conversão (%)"
                    stroke={YELLOW_LINE}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: YELLOW_LINE, stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    activeDot={{ r: 6 }}
                    connectNulls
                  >
                    <LabelList
                      dataKey="pctLabel"
                      position="top"
                      offset={10}
                      style={{ fontSize: 10, fill: '#A16207', fontWeight: 600 }}
                    />
                  </Line>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-[13px] text-[#6B7280]">
              Sem dados para exibir.
            </div>
          )}
        </div>
      </section>

      {/* GRAPH 2: Visão por Executivo (ComposedChart) */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#F3F4F6]">
          <div>
            <h2 className="text-[15px] font-semibold text-[#202124]">
              Visão por Executivo
              {filters.coordenador && (
                <span className="ml-2 text-[12px] font-normal text-[#E60000]">
                  (Coordenador: {filters.coordenador})
                </span>
              )}
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Compare maiores e menores resultados individuais. Clique em um executivo para abrir sua análise detalhada.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-md bg-[#F5F6F8] p-0.5 border border-[#E5E7EB]">
            <button
              onClick={() => setExecViewMode('top10')}
              className={`rounded px-2.5 py-1 text-[12px] font-medium cursor-pointer ${
                execViewMode === 'top10' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Maiores 10
            </button>
            <button
              onClick={() => setExecViewMode('bottom10')}
              className={`rounded px-2.5 py-1 text-[12px] font-medium cursor-pointer ${
                execViewMode === 'bottom10' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Menores 10
            </button>
            <button
              onClick={() => setExecViewMode('all')}
              className={`rounded px-2.5 py-1 text-[12px] font-medium cursor-pointer ${
                execViewMode === 'all' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Até 30
            </button>
          </div>
        </div>

        <div className="mt-4 h-[330px] w-full">
          {execChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={execChartData}
                margin={{ top: 26, right: 20, left: 4, bottom: 48 }}
                onClick={(state) => {
                  const idx = typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
                  if (idx >= 0 && execChartData[idx]) {
                    setSelectedExecPanel(execChartData[idx]);
                  }
                }}
                className="cursor-pointer"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 10.5, fill: '#202124' }}
                  angle={-28}
                  textAnchor="end"
                  interval={0}
                  height={68}
                />
                <YAxis yAxisId="qty" tick={{ fontSize: 11, fill: '#6B7280' }} />
                {perf.hasConversionMetric && (
                  <YAxis
                    yAxisId="pct"
                    orientation="right"
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: YELLOW_LINE }}
                  />
                )}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as PerformanceEntityRow;
                    return (
                      <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 shadow-lg text-[12px] space-y-1">
                        <div className="font-semibold text-[#202124]">{row.executivo}</div>
                        <div className="text-[11px] text-[#6B7280]">Coord.: {row.coordenador}</div>
                        <div className="text-[#374151] tabular-nums">
                          Total de condomínios: <strong>{formatNumber(row.totalCondominios)}</strong>
                        </div>
                        {perf.hasCondominiosVendaMetric && (
                          <div className="text-[#E60000] tabular-nums">
                            Condomínios c/ venda: <strong>{formatNumber(row.condominiosComVenda)}</strong>
                          </div>
                        )}
                        {perf.hasQtdVendasMetric && (
                          <div className="text-[#374151] tabular-nums">
                            Qtd. de vendas: <strong>{formatNumber(row.qtdVendas)}</strong>
                          </div>
                        )}
                        {row.conversaoPct !== null && (
                          <div className="text-[#CA8A04] tabular-nums font-semibold">
                            Conversão: {formatPercent(row.conversaoPct)}
                          </div>
                        )}
                        <div className="pt-1 border-t border-[#F3F4F6] text-[10px] text-[#6B7280]">
                          Clique para abrir análise individual
                        </div>
                      </div>
                    );
                  }}
                />
                {visibleSeries.totalCondominios && (
                  <Bar
                    yAxisId="qty"
                    dataKey="totalCondominios"
                    fill={GRAPHITE}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  >
                    <LabelList
                      dataKey="totalCondominios"
                      position="top"
                      formatter={(v: unknown) => formatNumber(Number(v))}
                      style={{ fontSize: 9.5, fill: '#202124' }}
                    />
                  </Bar>
                )}
                {perf.hasCondominiosVendaMetric && visibleSeries.condominiosComVenda && (
                  <Bar
                    yAxisId="qty"
                    dataKey="condominiosComVenda"
                    fill={CLARO_RED}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  >
                    <LabelList
                      dataKey="condominiosComVenda"
                      position="top"
                      formatter={(v: unknown) => formatNumber(Number(v))}
                      style={{ fontSize: 9.5, fill: CLARO_RED, fontWeight: 600 }}
                    />
                  </Bar>
                )}
                {perf.hasQtdVendasMetric && visibleSeries.qtdVendas && (
                  <Bar
                    yAxisId="qty"
                    dataKey="qtdVendas"
                    fill={MUTED_BAR}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                  />
                )}
                {perf.hasConversionMetric && visibleSeries.conversao && (
                  <Line
                    yAxisId="pct"
                    type="monotone"
                    dataKey="conversaoPct"
                    stroke={YELLOW_LINE}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: YELLOW_LINE, stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    connectNulls
                  >
                    <LabelList
                      dataKey="pctLabel"
                      position="top"
                      offset={10}
                      style={{ fontSize: 9.5, fill: '#A16207', fontWeight: 600 }}
                    />
                  </Line>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-[13px] text-[#6B7280]">
              Sem executivos encontrados para os filtros aplicados.
            </div>
          )}
        </div>
      </section>

      {/* GRAPH 3: Matriz de Performance (Dynamic Table with Subtotals) */}
      <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#202124]">
              Matriz de Performance Comercial
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Clique nos valores numéricos para abrir os registros originais que compõem o indicador.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={showSubtotals}
                onChange={(e) => setShowSubtotals(e.target.checked)}
                className="accent-[#E60000]"
              />
              Subtotais por coordenador
            </label>
            <button
              onClick={() =>
                exportPerformanceExcel(perf, activeBatch.periodLabel, filterSummary)
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
              <tr>
                {[
                  { key: 'coordenador', label: 'Coordenador', align: 'left' },
                  { key: 'executivo', label: 'Executivo', align: 'left' },
                  { key: 'carteira', label: 'Carteira', align: 'left' },
                  { key: 'totalCondominios', label: 'Total cond.', align: 'right' },
                  { key: 'condominiosComVenda', label: 'Cond. c/ venda', align: 'right' },
                  ...(perf.hasQtdVendasMetric
                    ? [{ key: 'qtdVendas', label: 'Qtd. vendas', align: 'right' }]
                    : []),
                  ...effectiveConfig.extraMetricCols.map((c) => ({
                    key: `extra:${c}`,
                    label: c,
                    align: 'right',
                  })),
                  { key: 'conversao', label: 'Conversão (%)', align: 'right' },
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleMatrixSort(col.key)}
                    className={`px-4 py-2.5 font-medium whitespace-nowrap cursor-pointer hover:text-[#202124] ${
                      col.align === 'right' ? 'text-right' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {showSubtotals
                ? perf.coordinatorSubtotals.map((sub) => (
                    <Fragment key={sub.coordenador}>
                      {sub.rows.map((r) => (
                        <tr key={r.key} className="hover:bg-[#F9FAFB]">
                          <td className="px-4 py-2 text-[#6B7280] whitespace-nowrap">
                            <button
                              onClick={() =>
                                setFilters((f) => ({
                                  ...f,
                                  coordenador: f.coordenador === r.coordenador ? '' : r.coordenador,
                                }))
                              }
                              className="hover:text-[#E60000] hover:underline cursor-pointer"
                            >
                              {r.coordenador}
                            </button>
                          </td>
                          <td className="px-4 py-2 font-medium text-[#202124] whitespace-nowrap">
                            <button
                              onClick={() => setSelectedExecPanel(r)}
                              className="hover:text-[#E60000] hover:underline cursor-pointer"
                            >
                              {r.executivo}
                            </button>
                          </td>
                          <td className="px-4 py-2 text-[#374151] whitespace-nowrap">
                            {r.carteira}
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums">
                            <button
                              onClick={() =>
                                setRecordDrilldown({
                                  title: `${r.executivo} · ${r.carteira}`,
                                  subtitle: `Total de condomínios (${formatNumber(r.totalCondominios)})`,
                                  records: r.records,
                                })
                              }
                              className="hover:text-[#E60000] hover:underline cursor-pointer"
                            >
                              {formatNumber(r.totalCondominios)}
                            </button>
                          </td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-[#E60000]">
                            {perf.hasCondominiosVendaMetric ? (
                              <button
                                onClick={() =>
                                  setRecordDrilldown({
                                    title: `Condomínios c/ venda — ${r.executivo}`,
                                    subtitle: `${r.carteira} · ${formatNumber(r.saleRecords.length)} registros`,
                                    records: r.saleRecords,
                                  })
                                }
                                className="hover:underline cursor-pointer"
                              >
                                {formatNumber(r.condominiosComVenda)}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                          {perf.hasQtdVendasMetric && (
                            <td className="px-4 py-2 text-right font-mono tabular-nums text-[#202124]">
                              {formatNumber(r.qtdVendas)}
                            </td>
                          )}
                          {effectiveConfig.extraMetricCols.map((c) => (
                            <td
                              key={c}
                              className="px-4 py-2 text-right font-mono tabular-nums text-[#374151]"
                            >
                              {formatNumber(r.extraMetrics[c] ?? 0)}
                            </td>
                          ))}
                          <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-[#CA8A04]">
                            {r.conversaoPct !== null ? formatPercent(r.conversaoPct) : '—'}
                          </td>
                        </tr>
                      ))}
                      {/* Subtotal Row */}
                      <tr key={`sub-${sub.coordenador}`} className="bg-[#F5F6F8] font-semibold">
                        <td className="px-4 py-2 text-[#202124]" colSpan={3}>
                          Subtotal — {sub.coordenador}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-[#202124]">
                          {formatNumber(sub.totalCondominios)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-[#E60000]">
                          {perf.hasCondominiosVendaMetric ? formatNumber(sub.condominiosComVenda) : '—'}
                        </td>
                        {perf.hasQtdVendasMetric && (
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-[#202124]">
                            {formatNumber(sub.qtdVendas)}
                          </td>
                        )}
                        {effectiveConfig.extraMetricCols.map((c) => (
                          <td
                            key={c}
                            className="px-4 py-2 text-right font-mono tabular-nums text-[#202124]"
                          >
                            {formatNumber(sub.extraMetrics[c] ?? 0)}
                          </td>
                        ))}
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-[#CA8A04]">
                          {sub.conversaoPct !== null ? formatPercent(sub.conversaoPct) : '—'}
                        </td>
                      </tr>
                    </Fragment>
                  ))
                : sortedMatrixRows.map((r) => (
                    <tr key={r.key} className="hover:bg-[#F9FAFB]">
                      <td className="px-4 py-2 text-[#6B7280] whitespace-nowrap">{r.coordenador}</td>
                      <td className="px-4 py-2 font-medium text-[#202124] whitespace-nowrap">
                        <button
                          onClick={() => setSelectedExecPanel(r)}
                          className="hover:text-[#E60000] hover:underline cursor-pointer"
                        >
                          {r.executivo}
                        </button>
                      </td>
                      <td className="px-4 py-2 text-[#374151] whitespace-nowrap">{r.carteira}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        <button
                          onClick={() =>
                            setRecordDrilldown({
                              title: `${r.executivo} · ${r.carteira}`,
                              subtitle: `Total de condomínios`,
                              records: r.records,
                            })
                          }
                          className="hover:text-[#E60000] hover:underline cursor-pointer"
                        >
                          {formatNumber(r.totalCondominios)}
                        </button>
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-[#E60000]">
                        {perf.hasCondominiosVendaMetric ? formatNumber(r.condominiosComVenda) : '—'}
                      </td>
                      {perf.hasQtdVendasMetric && (
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-[#202124]">
                          {formatNumber(r.qtdVendas)}
                        </td>
                      )}
                      {effectiveConfig.extraMetricCols.map((c) => (
                        <td key={c} className="px-4 py-2 text-right font-mono tabular-nums text-[#374151]">
                          {formatNumber(r.extraMetrics[c] ?? 0)}
                        </td>
                      ))}
                      <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-[#CA8A04]">
                        {r.conversaoPct !== null ? formatPercent(r.conversaoPct) : '—'}
                      </td>
                    </tr>
                  ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#202124] text-white font-semibold">
                <td className="px-4 py-3" colSpan={3}>
                  Total Geral Consolidado
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {formatNumber(perf.totals.totalCondominios)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {perf.hasCondominiosVendaMetric ? formatNumber(perf.totals.condominiosComVenda) : '—'}
                </td>
                {perf.hasQtdVendasMetric && (
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatNumber(perf.totals.qtdVendas)}
                  </td>
                )}
                {effectiveConfig.extraMetricCols.map((c) => (
                  <td key={c} className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatNumber(perf.totals.extraMetrics[c] ?? 0)}
                  </td>
                ))}
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#FACC15]">
                  {perf.totals.conversaoPct !== null ? formatPercent(perf.totals.conversaoPct) : '—'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Individual Executive Quick Analysis Modal */}
      {selectedExecPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setSelectedExecPanel(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-2xl rounded-xl border border-[#E5E7EB] bg-white shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <h3 className="text-[17px] font-semibold text-[#202124]">
                  {selectedExecPanel.executivo}
                </h3>
                <p className="text-[12px] text-[#6B7280]">
                  Coordenador: {selectedExecPanel.coordenador} · Período: {activeBatch.periodLabel}
                </p>
              </div>
              <button
                onClick={() => setSelectedExecPanel(null)}
                className="rounded p-1 text-[#6B7280] hover:bg-[#F5F6F8] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-[11px] text-[#6B7280]">Total condomínios</div>
                  <div className="font-mono text-[22px] font-semibold text-[#202124] tabular-nums">
                    {formatNumber(selectedExecPanel.totalCondominios)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280]">Cond. c/ venda</div>
                  <div className="font-mono text-[22px] font-semibold text-[#E60000] tabular-nums">
                    {perf.hasCondominiosVendaMetric
                      ? formatNumber(selectedExecPanel.condominiosComVenda)
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280]">Qtd. vendas</div>
                  <div className="font-mono text-[22px] font-semibold text-[#202124] tabular-nums">
                    {perf.hasQtdVendasMetric ? formatNumber(selectedExecPanel.qtdVendas) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280]">Conversão</div>
                  <div className="font-mono text-[22px] font-semibold text-[#CA8A04] tabular-nums">
                    {selectedExecPanel.conversaoPct !== null
                      ? formatPercent(selectedExecPanel.conversaoPct)
                      : '—'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
                <button
                  onClick={() => {
                    const recs = selectedExecPanel.records;
                    const name = selectedExecPanel.executivo;
                    setSelectedExecPanel(null);
                    setRecordDrilldown({
                      title: `Registros de ${name}`,
                      subtitle: `${formatNumber(recs.length)} registros em ${activeBatch.periodLabel}`,
                      records: recs,
                    });
                  }}
                  className="h-9 rounded-md border border-[#E5E7EB] bg-white px-4 text-[13px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
                >
                  Ver registros
                </button>
                {selectedExecPanel.executivo !== 'Sem responsável' && (
                  <button
                    onClick={() => {
                      const name = selectedExecPanel.executivo;
                      setSelectedExecPanel(null);
                      openExecutiveProfile(name);
                    }}
                    className="h-9 rounded-md bg-[#E60000] px-4 text-[13px] font-medium text-white hover:bg-[#B80000] cursor-pointer"
                  >
                    Abrir perfil completo
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Records Drill-Down Modal */}
      {recordDrilldown && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setRecordDrilldown(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[82vh] w-full max-w-4xl flex-col rounded-xl border border-[#E5E7EB] bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <h3 className="text-[16px] font-semibold text-[#202124]">
                  {recordDrilldown.title}
                </h3>
                <p className="text-[12px] text-[#6B7280]">{recordDrilldown.subtitle}</p>
              </div>
              <button
                onClick={() => setRecordDrilldown(null)}
                className="rounded p-1 text-[#6B7280] hover:bg-[#F5F6F8] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Código</th>
                    <th className="px-4 py-2.5 font-medium">Endereço</th>
                    <th className="px-4 py-2.5 font-medium">Cidade</th>
                    <th className="px-4 py-2.5 font-medium">Executivo</th>
                    <th className="px-4 py-2.5 font-medium">Carteira</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {recordDrilldown.records.slice(0, 200).map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => openRecordDrawer(r)}
                      className="hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <td className="px-4 py-2 font-mono font-medium text-[#202124]">
                        {r.codigoImovel || '(sem código)'}
                      </td>
                      <td className="px-4 py-2 text-[#374151]">{r.enderecoCompleto || '—'}</td>
                      <td className="px-4 py-2 text-[#6B7280]">{r.cidade || '—'}</td>
                      <td className="px-4 py-2 text-[#374151]">{r.executivo || 'Sem responsável'}</td>
                      <td className="px-4 py-2 text-[#6B7280]">{r.carteira || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Manual Commercial Field Configuration Modal */}
      {showConfigModal && draftConfig && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setShowConfigModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[86vh] w-full max-w-2xl flex-col rounded-xl border border-[#E5E7EB] bg-white shadow-2xl">
            <div className="border-b border-[#E5E7EB] px-6 py-4">
              <h3 className="text-[16px] font-semibold text-[#202124]">
                Configurar campos comerciais ({activeBatch.fileName})
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6B7280]">
                Associe manualmente as colunas existentes na planilha. Nenhum indicador é inventado ou confundido entre si.
              </p>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-[13px]">
              {/* Total de Condomínios */}
              <div className="space-y-2 border-b border-[#F3F4F6] pb-3">
                <label className="font-medium text-[#202124] block">
                  1. Total de condomínios (denominador)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={draftConfig.totalCondominiosMode}
                    onChange={(e) =>
                      setDraftConfig((d) =>
                        d ? { ...d, totalCondominiosMode: e.target.value as TotalCondominiosMode } : null
                      )
                    }
                    className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12px]"
                  >
                    <option value="unique_code">Contar COD_IMOVEL / CD_IMOVEL únicos</option>
                    <option value="row_count">Contar linhas da planilha</option>
                    <option value="column_sum">Somar coluna numérica</option>
                  </select>
                  {draftConfig.totalCondominiosMode === 'column_sum' && (
                    <select
                      value={draftConfig.totalCondominiosCol}
                      onChange={(e) =>
                        setDraftConfig((d) => (d ? { ...d, totalCondominiosCol: e.target.value } : null))
                      }
                      className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 font-mono text-[12px]"
                    >
                      <option value="">(Selecione uma coluna)</option>
                      {catalog.numericHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Condomínios com venda */}
              <div className="space-y-1.5 border-b border-[#F3F4F6] pb-3">
                <label className="font-medium text-[#202124] block">
                  2. Condomínios com venda (coluna indicadora ou contagem)
                </label>
                <select
                  value={draftConfig.condominiosComVendaCol}
                  onChange={(e) =>
                    setDraftConfig((d) => (d ? { ...d, condominiosComVendaCol: e.target.value } : null))
                  }
                  className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 font-mono text-[12px]"
                >
                  <option value="">(Não associar / derivar de Qtd. Vendas &gt; 0)</option>
                  {catalog.allHeaders.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quantidade de vendas */}
              <div className="space-y-1.5 border-b border-[#F3F4F6] pb-3">
                <label className="font-medium text-[#202124] block">
                  3. Quantidade de vendas (separada da contagem de condomínios)
                </label>
                <select
                  value={draftConfig.qtdVendasCol}
                  onChange={(e) =>
                    setDraftConfig((d) => (d ? { ...d, qtdVendasCol: e.target.value } : null))
                  }
                  className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 font-mono text-[12px]"
                >
                  <option value="">(Não disponível nesta base)</option>
                  {catalog.numericHeaders.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {/* Fórmula de Conversão */}
              <div className="space-y-2 border-b border-[#F3F4F6] pb-3">
                <label className="font-medium text-[#202124] block">
                  4. Cálculo de conversão (%)
                </label>
                <select
                  value={draftConfig.conversionMode}
                  onChange={(e) =>
                    setDraftConfig((d) =>
                      d ? { ...d, conversionMode: e.target.value as ConversionMode } : null
                    )
                  }
                  className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12px]"
                >
                  <option value="condominios_venda_sobre_total">
                    (Condomínios com venda ÷ Total de condomínios) × 100
                  </option>
                  <option value="vendas_sobre_total">
                    (Quantidade de vendas ÷ Total de condomínios) × 100
                  </option>
                  <option value="column_avg">Média de uma coluna de conversão existente</option>
                  <option value="none">Não calcular conversão</option>
                </select>
                {draftConfig.conversionMode === 'column_avg' && (
                  <select
                    value={draftConfig.conversaoCol}
                    onChange={(e) =>
                      setDraftConfig((d) => (d ? { ...d, conversaoCol: e.target.value } : null))
                    }
                    className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 font-mono text-[12px]"
                  >
                    <option value="">(Selecione uma coluna numérica)</option>
                    {catalog.numericHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Canal */}
              <div className="space-y-1.5 border-b border-[#F3F4F6] pb-3">
                <label className="font-medium text-[#202124] block">
                  5. Canal comercial (para filtro)
                </label>
                <select
                  value={draftConfig.canalCol}
                  onChange={(e) =>
                    setDraftConfig((d) => (d ? { ...d, canalCol: e.target.value } : null))
                  }
                  className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 font-mono text-[12px]"
                >
                  <option value="">(Não disponível nesta base)</option>
                  {catalog.allHeaders.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {/* Outros Indicadores */}
              <div className="space-y-2">
                <label className="font-medium text-[#202124] block">
                  6. Outros indicadores comerciais numéricos (exibidos na matriz)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto rounded-md border border-[#E5E7EB] p-2.5">
                  {catalog.numericHeaders.length > 0 ? (
                    catalog.numericHeaders.map((h) => {
                      const checked = draftConfig.extraMetricCols.includes(h);
                      return (
                        <label
                          key={h}
                          className="flex items-center gap-2 text-[12px] font-mono text-[#374151] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDraftConfig((d) => {
                                if (!d) return null;
                                const next = e.target.checked
                                  ? [...d.extraMetricCols, h]
                                  : d.extraMetricCols.filter((c) => c !== h);
                                return { ...d, extraMetricCols: next };
                              })
                            }
                            className="accent-[#E60000]"
                          />
                          <span className="truncate">{h}</span>
                        </label>
                      );
                    })
                  ) : (
                    <span className="text-[12px] text-[#6B7280]">
                      Nenhuma coluna numérica adicional detectada.
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] px-6 py-3.5">
              <button
                onClick={() => setShowConfigModal(false)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-white px-4 text-[13px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveFieldConfig}
                className="h-9 rounded-md bg-[#E60000] px-4 text-[13px] font-medium text-white hover:bg-[#B80000] cursor-pointer"
              >
                Aplicar configuração
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
