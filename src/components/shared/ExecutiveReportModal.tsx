import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileText,
  GitCompareArrows,
  Layers,
  Loader2,
  ShieldAlert,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import {
  applyGlobalFilters,
  buildAuditEvents,
  comparePeriods,
  computeDashboardKPIs,
  computeExecutiveProfiles,
  computePortfolioSummaries,
} from '../../engine/dataEngine';
import { buildMovementCenter } from '../../engine/movementCenterEngine';
import {
  computeCommercialPerformance,
  detectCommercialFields,
  loadSavedPerformanceConfig,
} from '../../engine/commercialPerformanceEngine';
import { buildMduDataset } from '../../engine/mduEngine';
import {
  EXECUTIVE_REPORT_CATALOG,
  ExecutiveReportType,
  generateExecutiveReportPdf,
  ReportDataScope,
} from '../../utils/executivePdfCenter';
import { formatNumber } from '../../utils/formatters';

interface ExecutiveReportModalProps {
  open: boolean;
  onClose: () => void;
}

const REPORT_ICONS: Record<ExecutiveReportType, React.ComponentType<{ className?: string }>> = {
  completo: FileText,
  tela_atual: Layers,
  territorial: BarChart3,
  carteiras: Briefcase,
  executivos: Users,
  movimentacoes: ArrowLeftRight,
  comparativo: GitCompareArrows,
  auditoria: ClipboardCheck,
  performance: TrendingUp,
  mdu: ShieldAlert,
};

export function ExecutiveReportModal({ open, onClose }: ExecutiveReportModalProps) {
  const {
    activeModule,
    batches,
    activeBatch,
    baseBatchId,
    targetBatchId,
    allRecordsByBatch,
    filters,
    filterOptions,
    getRawBatchSheets,
  } = useTerritory();

  const [reportType, setReportType] = useState<ExecutiveReportType>('completo');
  const [scope, setScope] = useState<ReportDataScope>('completa');
  const [includeFullAppendices, setIncludeFullAppendices] = useState(true);

  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [selectedBaseId, setSelectedBaseId] = useState<string>('');
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');
  const [selectedMduBatchId, setSelectedMduBatchId] = useState<string>('');

  const [modalCidade, setModalCidade] = useState<string>('');
  const [modalCoordenador, setModalCoordenador] = useState<string>('');
  const [modalExecutivo, setModalExecutivo] = useState<string>('');
  const [modalCarteira, setModalCarteira] = useState<string>('');

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const effectiveBatch = useMemo(() => {
    if (selectedBatchId) return batches.find((b) => b.id === selectedBatchId) ?? activeBatch;
    return activeBatch;
  }, [batches, selectedBatchId, activeBatch]);

  const effectiveBaseBatch = useMemo(() => {
    const id = selectedBaseId || baseBatchId;
    if (!id) return batches.length >= 2 ? batches[batches.length - 2] : null;
    return batches.find((b) => b.id === id) ?? null;
  }, [batches, selectedBaseId, baseBatchId]);

  const effectiveTargetBatch = useMemo(() => {
    const id = selectedTargetId || targetBatchId;
    if (!id) return batches.length >= 2 ? batches[batches.length - 1] : null;
    return batches.find((b) => b.id === id) ?? null;
  }, [batches, selectedTargetId, targetBatchId]);

  const autoMduBatch = useMemo(() => {
    if (selectedMduBatchId) return batches.find((b) => b.id === selectedMduBatchId) ?? null;
    return (
      batches.find((b) => b.fileName.toLowerCase().includes('mdu')) ??
      batches.find((b) =>
        b.sheets.some((s) => s.sheetName.toLowerCase().includes('base_geral_nd'))
      ) ??
      null
    );
  }, [batches, selectedMduBatchId]);

  const previewRecords = useMemo(() => {
    if (!effectiveBatch) return [];
    const raw = allRecordsByBatch[effectiveBatch.id] ?? [];
    if (scope === 'completa') return raw;
    return applyGlobalFilters(raw, {
      ...filters,
      cidade: modalCidade || filters.cidade,
      coordenador: modalCoordenador || filters.coordenador,
      executivo: modalExecutivo || filters.executivo,
      carteira: modalCarteira || filters.carteira,
    });
  }, [effectiveBatch, allRecordsByBatch, scope, filters, modalCidade, modalCoordenador, modalExecutivo, modalCarteira]);

  const filterDescription = useMemo(() => {
    if (scope === 'completa') return 'Base importada completa (sem filtros aplicados)';
    const parts: string[] = [];
    const effCidade = modalCidade || filters.cidade;
    const effCoord = modalCoordenador || filters.coordenador;
    const effExec = modalExecutivo || filters.executivo;
    const effCart = modalCarteira || filters.carteira;
    if (filters.search) parts.push(`Busca: "${filters.search}"`);
    if (filters.uf) parts.push(`UF: ${filters.uf}`);
    if (effCidade) parts.push(`Cidade: ${effCidade}`);
    if (effCoord) parts.push(`Coordenador: ${effCoord}`);
    if (effExec) parts.push(`Executivo: ${effExec}`);
    if (effCart) parts.push(`Carteira: ${effCart}`);
    if (filters.regional) parts.push(`Regional: ${filters.regional}`);
    if (filters.statusFilter) parts.push(`Status: ${filters.statusFilter}`);
    return parts.length > 0 ? parts.join(' · ') : 'Nenhum filtro ativo na tela';
  }, [scope, filters, modalCidade, modalCoordenador, modalExecutivo, modalCarteira]);

  if (!open) return null;

  const hasComparison =
    Boolean(effectiveBaseBatch) &&
    Boolean(effectiveTargetBatch) &&
    effectiveBaseBatch?.id !== effectiveTargetBatch?.id;

  const handleGenerate = async () => {
    if (batches.length === 0 || !effectiveBatch) {
      setErrorMsg('Importe pelo menos uma base Excel antes de gerar o relatório PDF.');
      return;
    }

    setGenerating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setProgress(2);
    setStage('Consolidando registros da camada central...');

    try {
      const baseRecs = effectiveBaseBatch ? allRecordsByBatch[effectiveBaseBatch.id] ?? [] : [];
      const targetRecs = effectiveTargetBatch ? allRecordsByBatch[effectiveTargetBatch.id] ?? [] : [];

      const scopedBaseRecs =
        scope === 'completa'
          ? baseRecs
          : applyGlobalFilters(baseRecs, {
              ...filters,
              cidade: modalCidade || filters.cidade,
              coordenador: modalCoordenador || filters.coordenador,
              executivo: modalExecutivo || filters.executivo,
              carteira: modalCarteira || filters.carteira,
            });

      const scopedTargetRecs =
        scope === 'completa'
          ? targetRecs
          : applyGlobalFilters(targetRecs, {
              ...filters,
              cidade: modalCidade || filters.cidade,
              coordenador: modalCoordenador || filters.coordenador,
              executivo: modalExecutivo || filters.executivo,
              carteira: modalCarteira || filters.carteira,
            });

      const comparison =
        hasComparison && effectiveBaseBatch && effectiveTargetBatch
          ? comparePeriods(effectiveBaseBatch, scopedBaseRecs, effectiveTargetBatch, scopedTargetRecs)
          : null;

      const movementCenter =
        hasComparison && effectiveBaseBatch && effectiveTargetBatch
          ? buildMovementCenter(effectiveBaseBatch, scopedBaseRecs, effectiveTargetBatch, scopedTargetRecs)
          : null;

      const kpis = computeDashboardKPIs(previewRecords, comparison);
      const executiveProfiles = computeExecutiveProfiles(previewRecords, comparison);
      const portfolioSummaries = computePortfolioSummaries(previewRecords, comparison);
      const auditEvents = buildAuditEvents(previewRecords, comparison);

      // Commercial Performance computation using exact saved or auto-detected mapping
      const perfCatalog = detectCommercialFields(effectiveBatch, previewRecords);
      const savedPerf = loadSavedPerformanceConfig(effectiveBatch);
      const perfCfg = savedPerf ?? perfCatalog.autoConfig;
      const performance = computeCommercialPerformance(previewRecords, perfCfg, {
        coordenador: '',
        executivo: '',
        cidade: '',
        carteira: '',
        canal: '',
        indicador: 'conversao',
      });

      // MDU dataset built directly from raw sheets in IndexedDB if an MDU workbook is loaded
      let mdu = null;
      if (autoMduBatch) {
        setStage(`Lendo abas da base MDU (${autoMduBatch.fileName})...`);
        const rawMduSheets = await getRawBatchSheets(autoMduBatch.id);
        let refPortfolio = null;
        if (effectiveBatch.id !== autoMduBatch.id) {
          const refRaw = await getRawBatchSheets(effectiveBatch.id);
          refPortfolio = {
            fileName: effectiveBatch.fileName,
            periodLabel: effectiveBatch.periodLabel,
            rawSheets: refRaw,
          };
        }
        mdu = buildMduDataset(autoMduBatch, rawMduSheets, refPortfolio);
      }

      const result = await generateExecutiveReportPdf({
        reportType,
        scope,
        activeModule,
        activeBatch: effectiveBatch,
        allBatches: batches,
        records: previewRecords,
        baseBatch: hasComparison ? effectiveBaseBatch : null,
        targetBatch: hasComparison ? effectiveTargetBatch : null,
        baseRecords: scopedBaseRecs,
        targetRecords: scopedTargetRecs,
        comparison,
        movementCenter,
        kpis,
        executiveProfiles,
        portfolioSummaries,
        auditEvents,
        performance,
        mdu,
        filterDescription,
        includeFullAppendices,
        onProgress: (pct, msg) => {
          setProgress(pct);
          setStage(msg);
        },
      });

      setSuccessMsg(
        `Arquivo "${result.fileName}" gerado com ${formatNumber(result.pageCount)} página(s).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Falha ao gerar PDF: ${err.message}`
          : 'Erro inesperado durante a geração do relatório PDF.'
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-center-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] bg-[#202124] px-5 py-4 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E60000] shrink-0">
              <FileText className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2
                id="report-center-title"
                className="text-[15px] sm:text-[16px] font-bold tracking-tight truncate"
              >
                CENTRAL DE RELATÓRIOS GERENCIAIS
              </h2>
              <p className="text-[11.5px] text-white/70 truncate">
                Geração executiva em PDF (A4 · gráficos vetoriais · anexos integrais · processamento local)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={generating}
            aria-label="Fechar Central de Relatórios"
            className="rounded-md p-1.5 text-white/75 hover:bg-white/10 hover:text-white cursor-pointer disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#F5F6F8]">
          {/* Step 1: 10 Report Cards */}
          <section>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#6B7280]">
                1. Selecione o tipo de relatório
              </h3>
              <span className="text-[11px] font-medium text-[#6B7280]">
                10 modelos executivos disponíveis
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {EXECUTIVE_REPORT_CATALOG.map((item) => {
                const Icon = REPORT_ICONS[item.id];
                const isSelected = reportType === item.id;
                const missingComp = item.requiresComparison && !hasComparison;
                const missingMdu = item.requiresMdu && !autoMduBatch;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setReportType(item.id);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className={`flex flex-col items-start text-left rounded-lg border p-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#E60000] bg-[#FEF2F2] ring-1 ring-[#E60000]/20'
                        : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isSelected ? 'text-[#E60000]' : 'text-[#6B7280]'
                          }`}
                        />
                        <span
                          className={`text-[12.5px] font-semibold truncate ${
                            isSelected ? 'text-[#B80000]' : 'text-[#202124]'
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] leading-snug text-[#6B7280] line-clamp-2">
                      {item.description}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[10.5px] font-medium">
                      <span className="text-[#6B7280]">{item.orientationLabel}</span>
                      {missingComp && (
                        <span className="text-amber-700">· Requer 2 períodos</span>
                      )}
                      {missingMdu && (
                        <span className="text-amber-700">· Sem base MDU</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Scope & Filters */}
          <section className="rounded-lg border border-[#E5E7EB] bg-white p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#6B7280]">
                  2. Modalidade, períodos e filtros
                </h3>
                <p className="text-[11.5px] text-[#6B7280]">
                  O PDF utiliza exclusivamente os dados reais carregados nesta sessão.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F5F6F8] p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setScope('completa')}
                  className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                    scope === 'completa'
                      ? 'bg-white text-[#202124] shadow-sm'
                      : 'text-[#6B7280] hover:text-[#202124]'
                  }`}
                >
                  Base completa
                </button>
                <button
                  type="button"
                  onClick={() => setScope('filtrada')}
                  className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                    scope === 'filtrada'
                      ? 'bg-[#E60000] text-white shadow-sm'
                      : 'text-[#6B7280] hover:text-[#202124]'
                  }`}
                >
                  Filtros aplicados
                </button>
              </div>
            </div>

            {/* Period selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">Base principal</span>
                <select
                  value={effectiveBatch?.id ?? ''}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12.5px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.periodLabel} ({b.fileName})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">Período anterior (Mov.)</span>
                <select
                  value={effectiveBaseBatch?.id ?? ''}
                  onChange={(e) => setSelectedBaseId(e.target.value)}
                  disabled={batches.length < 2}
                  className="w-full h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12.5px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none disabled:opacity-50"
                >
                  <option value="">{batches.length < 2 ? 'Indisponível (< 2 bases)' : 'Selecionar'}</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.periodLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">Período atual (Mov.)</span>
                <select
                  value={effectiveTargetBatch?.id ?? ''}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  disabled={batches.length < 2}
                  className="w-full h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12.5px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none disabled:opacity-50"
                >
                  <option value="">{batches.length < 2 ? 'Indisponível (< 2 bases)' : 'Selecionar'}</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.periodLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#6B7280]">Base MDU (opcional)</span>
                <select
                  value={autoMduBatch?.id ?? ''}
                  onChange={(e) => setSelectedMduBatchId(e.target.value)}
                  className="w-full h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12.5px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none"
                >
                  <option value="">Nenhuma base MDU selecionada</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.fileName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Extra optional filters when scope === 'filtrada' */}
            {scope === 'filtrada' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#E5E7EB]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">Cidade</span>
                  <select
                    value={modalCidade || filters.cidade}
                    onChange={(e) => setModalCidade(e.target.value)}
                    className="w-full h-9 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-[12px] text-[#202124] focus:border-[#E60000] focus:outline-none"
                  >
                    <option value="">Todas as cidades</option>
                    {filterOptions.cidades.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">Coordenador</span>
                  <select
                    value={modalCoordenador || filters.coordenador}
                    onChange={(e) => setModalCoordenador(e.target.value)}
                    className="w-full h-9 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-[12px] text-[#202124] focus:border-[#E60000] focus:outline-none"
                  >
                    <option value="">Todos os coordenadores</option>
                    {filterOptions.coordenadores.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">Executivo</span>
                  <select
                    value={modalExecutivo || filters.executivo}
                    onChange={(e) => setModalExecutivo(e.target.value)}
                    className="w-full h-9 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-[12px] text-[#202124] focus:border-[#E60000] focus:outline-none"
                  >
                    <option value="">Todos os executivos</option>
                    {filterOptions.executivos.map((e) => (
                      <option key={e} value={e}>{e}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#6B7280]">Carteira</span>
                  <select
                    value={modalCarteira || filters.carteira}
                    onChange={(e) => setModalCarteira(e.target.value)}
                    className="w-full h-9 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-[12px] text-[#202124] focus:border-[#E60000] focus:outline-none"
                  >
                    <option value="">Todas as carteiras</option>
                    {filterOptions.carteiras.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <label className="flex items-start gap-2.5 pt-2 border-t border-[#E5E7EB] cursor-pointer">
              <input
                type="checkbox"
                checked={includeFullAppendices}
                onChange={(e) => setIncludeFullAppendices(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#E60000] rounded cursor-pointer"
              />
              <div>
                <span className="block text-[12.5px] font-medium text-[#202124]">
                  Incluir anexos com todos os registros (100% dos dados, sem truncamento)
                </span>
                <span className="block text-[11px] text-[#6B7280]">
                  Ativa paginação automática com cabeçalhos repetidos para listar integralmente todas as linhas, movimentações, eventos e vendas MDU.
                </span>
              </div>
            </label>
          </section>

          {/* Live data readiness strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">Registros incluídos</div>
              <div className="text-[17px] font-bold font-mono tabular-nums text-[#202124]">
                {formatNumber(previewRecords.length)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">Bases importadas</div>
              <div className="text-[17px] font-bold font-mono tabular-nums text-[#202124]">
                {formatNumber(batches.length)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">Comparativo mensal</div>
              <div className="text-[13px] font-semibold text-[#202124] mt-1">
                {hasComparison
                  ? `${effectiveBaseBatch?.periodLabel} → ${effectiveTargetBatch?.periodLabel}`
                  : 'Não disponível'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">Base MDU</div>
              <div className="text-[13px] font-semibold text-[#202124] mt-1 truncate">
                {autoMduBatch ? autoMduBatch.fileName : 'Não carregada'}
              </div>
            </div>
          </div>

          {/* Progress bar */}
          {generating && (
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="flex items-center gap-2 font-medium text-[#202124]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E60000]" />
                  {stage}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#E60000]">
                  {Math.round(progress)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F6F8]">
                <div
                  className="h-full bg-[#E60000] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(2, progress))}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] text-red-900">
              <AlertCircle className="h-4 w-4 text-[#E60000] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[#E5E7EB] bg-white px-5 py-3.5 shrink-0">
          <div className="text-[11px] text-[#6B7280] truncate">
            Recorte: <span className="font-medium text-[#202124]">{filterDescription}</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className="h-9 rounded-md border border-[#E5E7EB] bg-white px-4 text-[12.5px] font-medium text-[#374151] hover:bg-[#F5F6F8] cursor-pointer disabled:opacity-50"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || batches.length === 0}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[#E60000] px-5 text-[12.5px] font-semibold text-white hover:bg-[#B80000] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Gerando PDF...
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  Gerar Relatório PDF
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
