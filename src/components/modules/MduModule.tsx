import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  GitCompare,
  History,
  LayoutDashboard,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { RawRowRecord } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';
import { buildMduDataset, MduSaleRecord } from '../../engine/mduEngine';
import { MduDashboardTab } from './mdu/MduDashboardTab';
import {
  MduAuditTab,
  MduConflictsTab,
  MduConfrontationTab,
  STATUS_COLOR_MAP,
} from './mdu/MduAuditAndConflictTabs';
import {
  MduCondoHistoryTab,
  MduExportTab,
  MduPerformanceTab,
} from './mdu/MduHistoryPerfExportTabs';

type MduTab =
  | 'dashboard'
  | 'auditoria'
  | 'confronto'
  | 'conflitos'
  | 'historico'
  | 'performance'
  | 'exportacao';

const MDU_TABS: Array<{ id: MduTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: '1. Dashboard MDU', icon: LayoutDashboard },
  { id: 'auditoria', label: '2. Auditoria de Vendas', icon: ClipboardList },
  { id: 'confronto', label: '3. Responsável × Vendedor', icon: GitCompare },
  { id: 'conflitos', label: '4. Central de Conflitos', icon: AlertTriangle },
  { id: 'historico', label: '5. Histórico por Condomínio', icon: History },
  { id: 'performance', label: '6. Performance Comercial', icon: TrendingUp },
  { id: 'exportacao', label: '7. Exportação', icon: Download },
];

export function MduModule() {
  const { batches, importFiles, importProgress, getRawBatchSheets } = useTerritory();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<MduTab>('dashboard');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [refBatchId, setRefBatchId] = useState<string>('');
  const [rawSheets, setRawSheets] = useState<Record<string, { headers: string[]; rows: RawRowRecord[] }> | null>(null);
  const [refRawSheets, setRefRawSheets] = useState<Record<string, { headers: string[]; rows: RawRowRecord[] }> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loginVersion, setLoginVersion] = useState(0);

  const [inspectRecord, setInspectRecord] = useState<MduSaleRecord | null>(null);
  const [condoJumpKey, setCondoJumpKey] = useState('');

  // Auto-select batch matching MDU / Dashboard_MDU first, otherwise latest batch
  const activeBatch = useMemo(() => {
    if (selectedBatchId) {
      const found = batches.find((b) => b.id === selectedBatchId);
      if (found) return found;
    }
    const mduCandidate = [...batches]
      .reverse()
      .find((b) => b.fileName.toLowerCase().includes('mdu') || b.sheets.some((s) => s.sheetName.toLowerCase().includes('mdu')));
    return mduCandidate ?? batches[batches.length - 1] ?? null;
  }, [batches, selectedBatchId]);

  const refBatch = useMemo(() => {
    if (!refBatchId) return null;
    return batches.find((b) => b.id === refBatchId) ?? null;
  }, [batches, refBatchId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!activeBatch) {
        setRawSheets(null);
        return;
      }
      setLoading(true);
      try {
        const sheets = await getRawBatchSheets(activeBatch.id);
        if (!cancelled) setRawSheets(sheets);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeBatch, getRawBatchSheets]);

  useEffect(() => {
    let cancelled = false;
    async function loadRef() {
      if (!refBatch || refBatch.id === activeBatch?.id) {
        setRefRawSheets(null);
        return;
      }
      const sheets = await getRawBatchSheets(refBatch.id);
      if (!cancelled) setRefRawSheets(sheets);
    }
    void loadRef();
    return () => {
      cancelled = true;
    };
  }, [refBatch, activeBatch?.id, getRawBatchSheets]);

  const dataset = useMemo(() => {
    if (!activeBatch || !rawSheets) return null;
    // Reference loginVersion so manual login overrides recompute immediately
    void loginVersion;
    const refPayload =
      refBatch && refRawSheets
        ? {
            fileName: refBatch.fileName,
            periodLabel: refBatch.periodLabel,
            rawSheets: refRawSheets,
          }
        : null;
    return buildMduDataset(activeBatch, rawSheets, refPayload);
  }, [activeBatch, rawSheets, refBatch, refRawSheets, loginVersion]);

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const imported = await importFiles(Array.from(fileList));
    if (imported.length > 0) {
      setSelectedBatchId(imported[imported.length - 1].id);
    }
  };

  if (batches.length === 0) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#E60000]">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-[20px] font-semibold text-[#202124]">
            MDU — Inteligência e Auditoria de Vendas
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-[14px] text-[#6B7280]">
            Importe o arquivo <strong>Dashboard_MDU (6).xlsx</strong> (ou qualquer planilha mensal MDU). Todas as 9 abas serão lidas integralmente pela camada central do sistema, preservando 100% das linhas, colunas e origem de cada registro.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              void handleUpload(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={Boolean(importProgress?.active)}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-[#E60000] px-5 text-[14px] font-medium text-white hover:bg-[#B80000] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Importar Dashboard_MDU (6).xlsx
          </button>
          {importProgress?.active && (
            <div className="mx-auto mt-5 max-w-md text-[12px] text-[#6B7280]">
              {importProgress.message} ({importProgress.percent}%)
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Batch & Reference Controls */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Arquivo MDU (camada central)
              </label>
              <select
                value={activeBatch?.id ?? ''}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.fileName} ({b.periodLabel} · {b.sheets.length} abas)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Carteira de referência (opcional)
              </label>
              <select
                value={refBatchId}
                onChange={(e) => setRefBatchId(e.target.value)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
              >
                <option value="">Usar aba CarteiraExecutivos_Premium do próprio MDU</option>
                {batches
                  .filter((b) => b.id !== activeBatch?.id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      Cruzar com: {b.fileName} ({b.periodLabel})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                void handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={Boolean(importProgress?.active)}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#E60000]" />
              {importProgress?.active ? `${importProgress.percent}% lendo...` : 'Importar planilha MDU'}
            </button>
          </div>
        </div>
      </div>

      {/* Sub-modules Tab Bar */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#E5E7EB]/60 p-1">
        {MDU_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280] hover:text-[#202124]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#E60000]' : 'text-[#6B7280]'}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      {loading || !dataset ? (
        <div className="h-64 rounded-lg border border-[#E5E7EB] bg-white animate-pulse" />
      ) : tab === 'dashboard' ? (
        <MduDashboardTab
          dataset={dataset}
          onJumpToTab={(t) => setTab(t as MduTab)}
          onSelectCondo={(cdKey) => {
            setCondoJumpKey(cdKey);
            setTab('historico');
          }}
        />
      ) : tab === 'auditoria' ? (
        <MduAuditTab dataset={dataset} onSelectRecord={setInspectRecord} />
      ) : tab === 'confronto' ? (
        <MduConfrontationTab
          dataset={dataset}
          onSelectRecord={setInspectRecord}
          onRefreshLogins={() => setLoginVersion((v) => v + 1)}
        />
      ) : tab === 'conflitos' ? (
        <MduConflictsTab dataset={dataset} onSelectRecord={setInspectRecord} />
      ) : tab === 'historico' ? (
        <MduCondoHistoryTab
          dataset={dataset}
          initialCondoKey={condoJumpKey}
          onSelectRecord={setInspectRecord}
        />
      ) : tab === 'performance' ? (
        <MduPerformanceTab dataset={dataset} />
      ) : (
        <MduExportTab dataset={dataset} />
      )}

      {/* Raw Record Provenance Inspection Modal */}
      {inspectRecord && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/30" onClick={() => setInspectRecord(null)} aria-hidden="true" />
          <div className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white border-l border-[#E5E7EB] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] px-6 py-4">
              <div>
                <div className={`text-[11px] uppercase tracking-wide ${STATUS_COLOR_MAP[inspectRecord.status]}`}>
                  {inspectRecord.status}
                </div>
                <h3 className="mt-0.5 font-mono text-[17px] font-semibold text-[#202124]">
                  {inspectRecord.cdImovel || '(sem CD_IMOVEL)'} · Contrato {inspectRecord.nrContrato || '—'}
                </h3>
                <p className="text-[12px] text-[#6B7280]">{inspectRecord.statusNote}</p>
              </div>
              <button onClick={() => setInspectRecord(null)} className="rounded p-1.5 text-[#6B7280] hover:bg-[#F5F6F8] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-[12px]">
              <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-4">
                <div>
                  <div className="text-[#6B7280]">Responsável pela carteira</div>
                  <div className="font-semibold text-[#202124]">{inspectRecord.executivoResponsavel || 'Sem responsável'}</div>
                  <div className="text-[11px] text-[#6B7280]">
                    {inspectRecord.portfolioRef ? `${inspectRecord.portfolioRef.sourceSheet} · L${inspectRecord.portfolioRef.sourceRow}` : 'Não localizado na carteira'}
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Vendedor (login original preservado)</div>
                  <div className="font-semibold text-[#202124]">{inspectRecord.vendedorIdentificado || 'Login não identificado'}</div>
                  <div className="font-mono text-[11px] text-[#6B7280]">
                    {inspectRecord.cdLoginVendedor || '—'}
                    {inspectRecord.loginSourceSheet ? ` (${inspectRecord.loginSourceSheet})` : ''}
                  </div>
                </div>
              </div>

              <section>
                <div className="text-[12px] font-semibold text-[#202124] pb-2 border-b border-[#E5E7EB]">
                  Dados brutos da venda — {inspectRecord.sourceSheet} · Linha {inspectRecord.sourceRow}
                </div>
                <table className="mt-2 w-full border border-[#E5E7EB] text-[11.5px]">
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {Object.entries(inspectRecord.rawValues).map(([k, v]) => (
                      <tr key={k}>
                        <th className="w-2/5 bg-[#F9FAFB] px-3 py-1.5 text-left font-mono text-[#4B5563] break-all">{k}</th>
                        <td className="px-3 py-1.5 text-[#202124] break-all">{v === null || v === '' ? '—' : String(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {inspectRecord.portfolioRef && (
                <section>
                  <div className="text-[12px] font-semibold text-[#202124] pb-2 border-b border-[#E5E7EB]">
                    Dados brutos da carteira — {inspectRecord.portfolioRef.sourceSheet} · Linha {inspectRecord.portfolioRef.sourceRow}
                  </div>
                  <table className="mt-2 w-full border border-[#E5E7EB] text-[11.5px]">
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {Object.entries(inspectRecord.portfolioRef.rawValues).map(([k, v]) => (
                        <tr key={k}>
                          <th className="w-2/5 bg-[#F9FAFB] px-3 py-1.5 text-left font-mono text-[#4B5563] break-all">{k}</th>
                          <td className="px-3 py-1.5 text-[#202124] break-all">{v === null || v === '' ? '—' : String(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
