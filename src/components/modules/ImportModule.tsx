import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { CanonicalFieldKey, ImportBatch, SheetColumnMapping } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';
import { CANONICAL_FIELDS, getEffectiveMapping } from '../../utils/columnMatcher';
import {
  downloadXlsx,
  formatBytes,
  formatDateTime,
  formatNumber,
  formatPercent,
  periodKeyToLabel,
} from '../../utils/formatters';

export function ImportModule() {
  const {
    batches,
    importProgress,
    importFiles,
    updateSheetManualMapping,
    updateBatchPeriod,
    updateBatchSheetFilter,
    removeBatch,
    getRawBatchSheets,
    setActiveBatchId,
    setActiveModule,
    comparison,
  } = useTerritory();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [mappingEditor, setMappingEditor] = useState<{
    batchId: string;
    sheetName: string;
    draft: SheetColumnMapping;
  } | null>(null);
  const [editingPeriodBatch, setEditingPeriodBatch] = useState<{
    id: string;
    periodKey: string;
  } | null>(null);

  const inspectedBatch: ImportBatch | null =
    batches.find((b) => b.id === selectedBatchId) ?? batches[batches.length - 1] ?? null;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const created = await importFiles(files);
    if (created.length > 0) {
      setSelectedBatchId(created[created.length - 1].id);
    }
  };

  const openMappingEditor = (batch: ImportBatch, sheetName: string) => {
    const sh = batch.sheets.find((s) => s.sheetName === sheetName);
    if (!sh) return;
    const effective = getEffectiveMapping(sh.autoMapping, sh.manualMapping);
    setMappingEditor({ batchId: batch.id, sheetName, draft: { ...effective } });
  };

  const handleSaveMapping = async () => {
    if (!mappingEditor) return;
    await updateSheetManualMapping(
      mappingEditor.batchId,
      mappingEditor.sheetName,
      mappingEditor.draft
    );
    setMappingEditor(null);
  };

  const handleExportRawBatch = async (batch: ImportBatch) => {
    const rawBySheet = await getRawBatchSheets(batch.id);
    const sheets = Object.entries(rawBySheet).map(([name, payload]) => ({
      name,
      rows: payload.rows.map((r) => ({ __LINHA_EXCEL: r.rowNumber, ...r.values })),
    }));
    downloadXlsx(sheets, `raw_preservado_${batch.fileName.replace(/\.[^.]+$/, '')}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed bg-white p-8 text-center transition-colors ${
          dragOver ? 'border-[#E60000] bg-[#FEF2F2]/40' : 'border-[#D1D5DB]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#E60000]">
          <Upload className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-[17px] font-semibold text-[#202124]">
          Importar bases mensais Excel ou CSV
        </h2>
        <p className="mx-auto mt-1.5 max-w-xl text-[13px] text-[#6B7280]">
          Arraste ou selecione um ou mais arquivos (ex.: <strong>outubro.xlsx</strong> e{' '}
          <strong>novembro.xlsx</strong>). O sistema lê 100% das abas, linhas e colunas em Web Worker, preservando os valores originais e o histórico de períodos anteriores.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={Boolean(importProgress?.active)}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-[#E60000] px-5 text-[13px] font-medium text-white hover:bg-[#B80000] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Selecionar arquivos (.xlsx, .xls, .csv)
          </button>
          {batches.length > 0 && (
            <button
              onClick={() => setActiveModule('dashboard')}
              className="inline-flex h-10 items-center rounded-md border border-[#E5E7EB] bg-white px-5 text-[13px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
            >
              Ir para Dashboard Executivo
            </button>
          )}
        </div>

        {/* Live Web Worker Progress */}
        {importProgress?.active && (
          <div className="mx-auto mt-6 max-w-lg rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-left">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium text-[#202124] truncate">
                [{importProgress.fileIndex}/{importProgress.totalFiles}] {importProgress.message}
              </span>
              <span className="font-mono font-semibold text-[#E60000] tabular-nums pl-2">
                {importProgress.percent}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
              <div
                className="h-full bg-[#E60000] transition-all duration-150"
                style={{ width: `${importProgress.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Import History List */}
      {batches.length > 0 && (
        <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-5 py-4">
            <div>
              <h3 className="text-[15px] font-semibold text-[#202124]">
                Histórico de importações e períodos ({batches.length})
              </h3>
              <p className="text-[12px] text-[#6B7280]">
                Nenhuma base histórica é excluída automaticamente durante novas importações.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Arquivo</th>
                  <th className="px-4 py-2.5 font-medium">Período</th>
                  <th className="px-4 py-2.5 font-medium text-right">Abas</th>
                  <th className="px-4 py-2.5 font-medium text-right">Linhas Excel</th>
                  <th className="px-4 py-2.5 font-medium text-right">Processadas</th>
                  <th className="px-4 py-2.5 font-medium text-right">Rejeitadas</th>
                  <th className="px-4 py-2.5 font-medium text-right">Concluído</th>
                  <th className="px-4 py-2.5 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {batches.map((b) => {
                  const isSelected = inspectedBatch?.id === b.id;
                  const isEditingPeriod = editingPeriodBatch?.id === b.id;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBatchId(b.id)}
                      className={`cursor-pointer ${isSelected ? 'bg-[#FEF2F2]/40' : 'hover:bg-[#F9FAFB]'}`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 text-[#E60000] shrink-0" />
                          <div>
                            <div className="font-semibold text-[#202124]">{b.fileName}</div>
                            <div className="text-[11px] text-[#6B7280]">
                              {formatBytes(b.fileSize)} · {formatDateTime(b.uploadedAt)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td
                        className="px-4 py-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isEditingPeriod ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="month"
                              value={editingPeriodBatch.periodKey}
                              onChange={(e) =>
                                setEditingPeriodBatch({ id: b.id, periodKey: e.target.value })
                              }
                              className="h-7 rounded border border-[#E5E7EB] px-1.5 text-[12px]"
                            />
                            <button
                              onClick={() => {
                                if (editingPeriodBatch.periodKey) {
                                  void updateBatchPeriod(
                                    b.id,
                                    editingPeriodBatch.periodKey,
                                    periodKeyToLabel(editingPeriodBatch.periodKey)
                                  );
                                }
                                setEditingPeriodBatch(null);
                              }}
                              className="text-[11px] font-medium text-[#E60000] hover:underline cursor-pointer"
                            >
                              Salvar
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() =>
                              setEditingPeriodBatch({
                                id: b.id,
                                periodKey: /^\d{4}-\d{2}$/.test(b.periodKey)
                                  ? b.periodKey
                                  : new Date().toISOString().slice(0, 7),
                              })
                            }
                            className="font-medium text-[#202124] hover:text-[#E60000] hover:underline cursor-pointer"
                            title="Clique para ajustar o período mensal"
                          >
                            {b.periodLabel}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                        {b.sheets.length}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                        {formatNumber(b.totalRowsInExcel)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#202124]">
                        {formatNumber(b.totalProcessedRows)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6B7280]">
                        {formatNumber(b.totalRejectedRows)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15803D] font-medium">
                        {formatPercent(b.integrityPercent, 0)}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => {
                              setActiveBatchId(b.id);
                              setActiveModule('dashboard');
                            }}
                            className="text-[12px] font-medium text-[#E60000] hover:underline cursor-pointer"
                          >
                            Abrir BI
                          </button>
                          <button
                            onClick={() => void handleExportRawBatch(b)}
                            className="rounded p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#202124] cursor-pointer"
                            title="Exportar camada bruta preservada"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => void removeBatch(b.id)}
                            className="rounded p-1 text-[#6B7280] hover:bg-red-50 hover:text-[#E60000] cursor-pointer"
                            title="Remover base"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Integrity & Reconciliation Module for Selected Batch */}
      {inspectedBatch && (
        <section className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                <h3 className="text-[15px] font-semibold text-[#202124]">
                  Relatório de integridade e conferência — {inspectedBatch.fileName}
                </h3>
              </div>
              <p className="mt-0.5 text-[12px] text-[#6B7280]">
                Conferência: {formatNumber(inspectedBatch.totalRowsInExcel)} linhas no Excel ={' '}
                {formatNumber(inspectedBatch.totalProcessedRows)} processadas +{' '}
                {formatNumber(inspectedBatch.totalRejectedRows)} rejeitadas justificadas (tempo:{' '}
                {inspectedBatch.durationMs} ms)
              </p>
            </div>
            {inspectedBatch.sheets.length > 1 && (
              <div className="flex items-center gap-2 text-[12px]">
                <span className="text-[#6B7280]">Abas ativas no BI:</span>
                <select
                  value={inspectedBatch.activeSheetFilter ?? '__ALL__'}
                  onChange={(e) => void updateBatchSheetFilter(inspectedBatch.id, e.target.value)}
                  className="h-8 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[#202124] cursor-pointer"
                >
                  <option value="__ALL__">Todas as abas ({inspectedBatch.sheets.length})</option>
                  {inspectedBatch.sheets.map((s) => (
                    <option key={s.sheetName} value={s.sheetName}>
                      {s.sheetName} ({formatNumber(s.processedRows)} linhas)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 p-5 border-b border-[#E5E7EB] bg-[#FAFAFA]">
            <div>
              <div className="text-[11px] text-[#6B7280]">Registros processados</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#202124] tabular-nums">
                {formatNumber(inspectedBatch.totalProcessedRows)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Rejeitados (justif.)</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#374151] tabular-nums">
                {formatNumber(inspectedBatch.totalRejectedRows)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Colunas máximas</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#202124] tabular-nums">
                {formatNumber(inspectedBatch.totalColumns)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Campos vazios</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#6B7280] tabular-nums">
                {formatNumber(inspectedBatch.totalEmptyCells)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Duplicidades</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#B45309] tabular-nums">
                {formatNumber(inspectedBatch.totalDuplicates)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Divergências entre bases</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#E60000] tabular-nums">
                {comparison ? formatNumber(comparison.counts.divergentes) : '—'}
              </div>
            </div>
          </div>

          {/* Per-sheet breakdown */}
          <div className="divide-y divide-[#E5E7EB]">
            {inspectedBatch.sheets.map((sh) => {
              const eff = getEffectiveMapping(sh.autoMapping, sh.manualMapping);
              return (
                <div key={sh.sheetName} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[14px] font-semibold text-[#202124]">
                        Aba: {sh.sheetName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280] tabular-nums">
                        <span>{formatNumber(sh.totalRowsInExcel)} linhas no Excel</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatNumber(sh.processedRows)} processadas</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatNumber(sh.rejectedRows)} vazias/rejeitadas</span>
                        <span aria-hidden="true">·</span>
                        <span>{sh.columnCount} colunas</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatNumber(sh.duplicateKeyCount)} duplicidades</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatPercent(sh.processingPercent, 0)} concluído</span>
                      </div>
                    </div>
                    <button
                      onClick={() => openMappingEditor(inspectedBatch, sh.sheetName)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Mapeamento manual de colunas
                    </button>
                  </div>

                  {/* Mapped fields summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[12px]">
                    {CANONICAL_FIELDS.filter((f) => eff[f.key]).map((f) => (
                      <div
                        key={f.key}
                        className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-[#6B7280] truncate">{f.label}</span>
                        <span className="font-mono font-medium text-[#202124] truncate">
                          {eff[f.key]}
                        </span>
                      </div>
                    ))}
                  </div>

                  {!sh.hasPrimaryKeyColumn && (
                    <div className="text-[12px] text-[#B45309]">
                      Atenção: nenhuma coluna identificada automaticamente como COD_IMOVEL / CD_IMOVEL nesta aba. Use &ldquo;Mapeamento manual de colunas&rdquo; se existir uma chave com nome diferente.
                    </div>
                  )}

                  {sh.unmappedColumns.length > 0 && (
                    <div className="text-[12px] text-[#6B7280]">
                      <strong className="font-medium text-[#374151]">
                        Colunas extras preservadas na camada bruta ({sh.unmappedColumns.length}):
                      </strong>{' '}
                      <span className="font-mono text-[11px]">
                        {sh.unmappedColumns.join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Manual Column Mapping Modal */}
      {mappingEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setMappingEditor(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-[#E5E7EB] bg-white shadow-2xl">
            <div className="border-b border-[#E5E7EB] px-6 py-4">
              <h3 className="text-[16px] font-semibold text-[#202124]">
                Mapeamento manual de colunas — Aba &ldquo;{mappingEditor.sheetName}&rdquo;
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6B7280]">
                Ajuste a correspondência entre os cabeçalhos originais da planilha e os campos do sistema. Os dados brutos originais nunca são alterados.
              </p>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              {(() => {
                const batch = batches.find((b) => b.id === mappingEditor.batchId);
                const sh = batch?.sheets.find((s) => s.sheetName === mappingEditor.sheetName);
                const headers = sh?.headers ?? [];
                return CANONICAL_FIELDS.map((field) => (
                  <div
                    key={field.key}
                    className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2 border-b border-[#F3F4F6] pb-2.5"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[#202124]">
                        {field.label}
                        {field.priority && (
                          <span className="ml-1.5 text-[11px] font-normal text-[#E60000]">
                            prioritário
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#6B7280]">{field.description}</div>
                    </div>
                    <select
                      value={mappingEditor.draft[field.key] ?? '__NONE__'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMappingEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                draft: {
                                  ...prev.draft,
                                  [field.key as CanonicalFieldKey]: val,
                                },
                              }
                            : null
                        );
                      }}
                      className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 font-mono text-[12px] text-[#202124] cursor-pointer"
                    >
                      <option value="__NONE__">(Não mapear)</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ));
              })()}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] px-6 py-3.5">
              <button
                onClick={() => setMappingEditor(null)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-white px-4 text-[13px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={() => void handleSaveMapping()}
                className="h-9 rounded-md bg-[#E60000] px-4 text-[13px] font-medium text-white hover:bg-[#B80000] cursor-pointer"
              >
                Aplicar mapeamento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
