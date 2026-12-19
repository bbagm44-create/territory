import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AuditEvent,
  ComparisonResult,
  DashboardKPIs,
  ExecutiveProfile,
  GeocacheEntry,
  GlobalFilters,
  ImportBatch,
  ModuleId,
  NormalizedRecord,
  PortfolioSummary,
  RawRowRecord,
  SheetColumnMapping,
} from '../types/territory';
import {
  clearAllData,
  deleteBatchAndRawRows,
  loadAllBatches,
  loadGeocacheMap,
  loadRawRowsForBatch,
  saveBatchWithRawSheets,
  saveGeocacheEntry,
  updateBatchMetadata,
} from '../db/territoryDb';
import {
  applyGlobalFilters,
  buildAuditEvents,
  comparePeriods,
  computeDashboardKPIs,
  computeExecutiveProfiles,
  computePortfolioSummaries,
  normalizeBatchRecords,
} from '../engine/dataEngine';
import { detectPeriodFromFileName } from '../utils/formatters';
import { getEffectiveMapping } from '../utils/columnMatcher';
import type { WorkerResponseMessage } from '../workers/excelWorker';

export interface ImportProgressState {
  active: boolean;
  fileName: string;
  fileIndex: number;
  totalFiles: number;
  percent: number;
  message: string;
}

export interface GeocodingState {
  active: boolean;
  completed: number;
  total: number;
  found: number;
  failed: number;
  currentAddress: string;
}

const DEFAULT_FILTERS: GlobalFilters = {
  search: '',
  cidade: '',
  uf: '',
  executivo: '',
  coordenador: '',
  carteira: '',
  regional: '',
  statusFilter: '',
};

interface TerritoryContextValue {
  // Navigation
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  selectedExecutiveName: string | null;
  openExecutiveProfile: (name: string) => void;
  closeExecutiveProfile: () => void;

  // Loading & errors
  isInitializing: boolean;
  importProgress: ImportProgressState | null;
  lastError: string | null;
  clearError: () => void;
  lastNotice: string | null;
  clearNotice: () => void;

  // Raw & Batches
  batches: ImportBatch[];
  activeBatchId: string | null;
  setActiveBatchId: (id: string) => void;
  baseBatchId: string | null;
  targetBatchId: string | null;
  setComparisonBatches: (baseId: string, targetId: string) => void;
  activeBatch: ImportBatch | null;
  baseBatch: ImportBatch | null;
  targetBatch: ImportBatch | null;

  // Normalized & Computed Central Data Layer
  allRecordsByBatch: Record<string, NormalizedRecord[]>;
  activeRecords: NormalizedRecord[];
  filteredRecords: NormalizedRecord[];
  comparison: ComparisonResult | null;
  kpis: DashboardKPIs;
  executiveProfiles: ExecutiveProfile[];
  portfolioSummaries: PortfolioSummary[];
  auditEvents: AuditEvent[];

  // Filter options derived strictly from activeRecords
  filterOptions: {
    cidades: string[];
    ufs: string[];
    executivos: string[];
    coordenadores: string[];
    carteiras: string[];
    regionais: string[];
  };
  filters: GlobalFilters;
  setFilters: React.Dispatch<React.SetStateAction<GlobalFilters>>;
  resetFilters: () => void;

  // Detail drawer
  selectedRecord: NormalizedRecord | null;
  openRecordDrawer: (record: NormalizedRecord) => void;
  openRecordById: (recordId: string) => void;
  closeRecordDrawer: () => void;
  getRecordHistory: (codigoKey: string) => NormalizedRecord[];

  // Actions
  importFiles: (files: File[], customPeriodOverrides?: Record<string, { periodKey: string; periodLabel: string }>) => Promise<ImportBatch[]>;
  updateSheetManualMapping: (batchId: string, sheetName: string, manualMapping: SheetColumnMapping) => Promise<void>;
  updateBatchPeriod: (batchId: string, periodKey: string, periodLabel: string) => Promise<void>;
  updateBatchSheetFilter: (batchId: string, sheetFilter: string) => Promise<void>;
  removeBatch: (batchId: string) => Promise<void>;
  resetWorkspace: () => Promise<void>;
  getRawBatchSheets: (batchId: string) => Promise<Record<string, { headers: string[]; rows: RawRowRecord[] }>>;

  // Geocoding (real OSM Nominatim, explicit user action)
  geocoding: GeocodingState;
  startGeocoding: (recordsToGeocode: NormalizedRecord[]) => Promise<void>;
  cancelGeocoding: () => void;
}

const TerritoryContext = createContext<TerritoryContextValue | null>(null);

export function TerritoryProvider({ children }: { children: React.ReactNode }) {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [selectedExecutiveName, setSelectedExecutiveName] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [rawCache, setRawCache] = useState<
    Record<string, Record<string, { headers: string[]; rows: RawRowRecord[] }>>
  >({});
  const [geocache, setGeocache] = useState<Map<string, GeocacheEntry>>(new Map());

  const [activeBatchId, setActiveBatchIdState] = useState<string | null>(null);
  const [baseBatchId, setBaseBatchId] = useState<string | null>(null);
  const [targetBatchId, setTargetBatchId] = useState<string | null>(null);

  const [filters, setFilters] = useState<GlobalFilters>(DEFAULT_FILTERS);
  const [selectedRecord, setSelectedRecord] = useState<NormalizedRecord | null>(null);

  const [geocoding, setGeocoding] = useState<GeocodingState>({
    active: false,
    completed: 0,
    total: 0,
    found: 0,
    failed: 0,
    currentAddress: '',
  });
  const geocodeAbortRef = useRef(false);

  // Hydrate persisted IndexedDB batches on boot
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const [loadedBatches, loadedGeocache] = await Promise.all([
          loadAllBatches(),
          loadGeocacheMap(),
        ]);
        if (cancelled) return;

        const nextRaw: Record<string, Record<string, { headers: string[]; rows: RawRowRecord[] }>> = {};
        for (const b of loadedBatches) {
          nextRaw[b.id] = await loadRawRowsForBatch(b.id);
        }
        if (cancelled) return;

        setGeocache(loadedGeocache);
        setBatches(loadedBatches);
        setRawCache(nextRaw);

        if (loadedBatches.length > 0) {
          const newest = loadedBatches[loadedBatches.length - 1];
          setActiveBatchIdState(newest.id);
          if (loadedBatches.length >= 2) {
            setBaseBatchId(loadedBatches[loadedBatches.length - 2].id);
            setTargetBatchId(newest.id);
          } else {
            setBaseBatchId(null);
            setTargetBatchId(newest.id);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLastError(
            err instanceof Error
              ? `Erro ao carregar dados salvos localmente: ${err.message}`
              : 'Erro ao inicializar armazenamento local.'
          );
        }
      } finally {
        if (!cancelled) setIsInitializing(false);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Recompute normalized records from central raw layer whenever batches, rawCache, or geocache change
  const allRecordsByBatch = useMemo(() => {
    const map: Record<string, NormalizedRecord[]> = {};
    for (const batch of batches) {
      const rawBySheet = rawCache[batch.id];
      if (!rawBySheet) continue;
      map[batch.id] = normalizeBatchRecords(batch, rawBySheet, geocache);
    }
    return map;
  }, [batches, rawCache, geocache]);

  const activeBatch = useMemo(
    () => batches.find((b) => b.id === activeBatchId) ?? batches[batches.length - 1] ?? null,
    [batches, activeBatchId]
  );

  const baseBatch = useMemo(
    () => batches.find((b) => b.id === baseBatchId) ?? null,
    [batches, baseBatchId]
  );

  const targetBatch = useMemo(
    () => batches.find((b) => b.id === targetBatchId) ?? null,
    [batches, targetBatchId]
  );

  const activeRecords = useMemo(() => {
    if (!activeBatch) return [];
    return allRecordsByBatch[activeBatch.id] ?? [];
  }, [activeBatch, allRecordsByBatch]);

  const filteredRecords = useMemo(
    () => applyGlobalFilters(activeRecords, filters),
    [activeRecords, filters]
  );

  const comparison = useMemo(() => {
    if (!baseBatch || !targetBatch || baseBatch.id === targetBatch.id) return null;
    const baseRecs = allRecordsByBatch[baseBatch.id] ?? [];
    const targetRecs = allRecordsByBatch[targetBatch.id] ?? [];
    return comparePeriods(baseBatch, baseRecs, targetBatch, targetRecs);
  }, [baseBatch, targetBatch, allRecordsByBatch]);

  const kpis = useMemo(
    () => computeDashboardKPIs(filteredRecords, comparison),
    [filteredRecords, comparison]
  );

  const executiveProfiles = useMemo(
    () => computeExecutiveProfiles(activeRecords, comparison),
    [activeRecords, comparison]
  );

  const portfolioSummaries = useMemo(
    () => computePortfolioSummaries(activeRecords, comparison),
    [activeRecords, comparison]
  );

  const auditEvents = useMemo(
    () => buildAuditEvents(activeRecords, comparison),
    [activeRecords, comparison]
  );

  const filterOptions = useMemo(() => {
    const cidades = new Set<string>();
    const ufs = new Set<string>();
    const executivos = new Set<string>();
    const coordenadores = new Set<string>();
    const carteiras = new Set<string>();
    const regionais = new Set<string>();

    for (const r of activeRecords) {
      if (r.cidade) cidades.add(r.cidade);
      if (r.uf) ufs.add(r.uf);
      if (r.executivo && !r.isUnassigned) executivos.add(r.executivo);
      if (r.coordenador) coordenadores.add(r.coordenador);
      if (r.carteira) carteiras.add(r.carteira);
      if (r.regional) regionais.add(r.regional);
    }

    return {
      cidades: Array.from(cidades).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      ufs: Array.from(ufs).sort(),
      executivos: Array.from(executivos).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      coordenadores: Array.from(coordenadores).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      carteiras: Array.from(carteiras).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      regionais: Array.from(regionais).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    };
  }, [activeRecords]);

  const setActiveBatchId = useCallback((id: string) => {
    setActiveBatchIdState(id);
    setFilters(DEFAULT_FILTERS);
  }, []);

  const setComparisonBatches = useCallback((baseId: string, targetId: string) => {
    setBaseBatchId(baseId);
    setTargetBatchId(targetId);
  }, []);

  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), []);

  const openExecutiveProfile = useCallback((name: string) => {
    setSelectedExecutiveName(name);
    setActiveModule('executivos');
  }, []);

  const closeExecutiveProfile = useCallback(() => {
    setSelectedExecutiveName(null);
  }, []);

  const openRecordDrawer = useCallback((record: NormalizedRecord) => {
    setSelectedRecord(record);
  }, []);

  const openRecordById = useCallback(
    (recordId: string) => {
      for (const list of Object.values(allRecordsByBatch)) {
        const found = list.find((r) => r.id === recordId);
        if (found) {
          setSelectedRecord(found);
          return;
        }
      }
    },
    [allRecordsByBatch]
  );

  const closeRecordDrawer = useCallback(() => {
    setSelectedRecord(null);
  }, []);

  const getRecordHistory = useCallback(
    (codigoKey: string): NormalizedRecord[] => {
      if (!codigoKey) return [];
      const history: NormalizedRecord[] = [];
      for (const batch of batches) {
        const recs = allRecordsByBatch[batch.id] ?? [];
        for (const r of recs) {
          if (r.codigoKey === codigoKey) {
            history.push(r);
          }
        }
      }
      return history;
    },
    [batches, allRecordsByBatch]
  );

  // Import files through Web Worker (100% of sheets, rows, columns preserved)
  const importFiles = useCallback(
    async (
      files: File[],
      customPeriodOverrides?: Record<string, { periodKey: string; periodLabel: string }>
    ): Promise<ImportBatch[]> => {
      if (files.length === 0) return [];
      setLastError(null);
      setLastNotice(null);

      const importedBatches: ImportBatch[] = [];
      const nextRawMap: Record<string, Record<string, { headers: string[]; rows: RawRowRecord[] }>> = {};

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const lowerName = file.name.toLowerCase();
        const fileType: 'xlsx' | 'xls' | 'csv' = lowerName.endsWith('.csv')
          ? 'csv'
          : lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')
          ? 'xls'
          : 'xlsx';

        if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls') && !lowerName.endsWith('.csv')) {
          setLastError(`Formato não suportado para "${file.name}". Envie arquivos .xlsx, .xls ou .csv.`);
          continue;
        }

        setImportProgress({
          active: true,
          fileName: file.name,
          fileIndex: i + 1,
          totalFiles: files.length,
          percent: 5,
          message: `Iniciando leitura de ${file.name}...`,
        });

        try {
          const buffer = await file.arrayBuffer();

          const workerResult = await new Promise<{
            durationMs: number;
            sheets: Array<{
              stats: ImportBatch['sheets'][number];
              headers: string[];
              rows: RawRowRecord[];
            }>;
          }>((resolve, reject) => {
            const worker = new Worker(new URL('../workers/excelWorker.ts', import.meta.url), {
              type: 'module',
            });

            worker.onmessage = (e: MessageEvent<WorkerResponseMessage>) => {
              const msg = e.data;
              if (msg.type === 'progress') {
                setImportProgress({
                  active: true,
                  fileName: file.name,
                  fileIndex: i + 1,
                  totalFiles: files.length,
                  percent: msg.percent,
                  message: msg.message,
                });
              } else if (msg.type === 'complete') {
                worker.terminate();
                resolve({ durationMs: msg.durationMs, sheets: msg.sheets });
              } else if (msg.type === 'error') {
                worker.terminate();
                reject(new Error(msg.message));
              }
            };

            worker.onerror = (err) => {
              worker.terminate();
              reject(new Error(err.message || 'Erro no worker de leitura Excel.'));
            };

            worker.postMessage({ fileName: file.name, fileType, buffer }, [buffer]);
          });

          setImportProgress({
            active: true,
            fileName: file.name,
            fileIndex: i + 1,
            totalFiles: files.length,
            percent: 95,
            message: `Persistindo camada bruta de ${file.name} no banco local...`,
          });

          const override = customPeriodOverrides?.[file.name];
          const detected = override ?? detectPeriodFromFileName(file.name);
          const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          const totalRowsInExcel = workerResult.sheets.reduce((s, sh) => s + sh.stats.totalRowsInExcel, 0);
          const totalProcessedRows = workerResult.sheets.reduce((s, sh) => s + sh.stats.processedRows, 0);
          const totalRejectedRows = workerResult.sheets.reduce((s, sh) => s + sh.stats.rejectedRows, 0);
          const totalEmptyCells = workerResult.sheets.reduce((s, sh) => s + sh.stats.emptyCells, 0);
          const totalDuplicates = workerResult.sheets.reduce((s, sh) => s + sh.stats.duplicateKeyCount, 0);
          const totalMissingKeys = workerResult.sheets.reduce((s, sh) => s + sh.stats.missingKeyCount, 0);
          const totalColumns = workerResult.sheets.reduce((max, sh) => Math.max(max, sh.stats.columnCount), 0);

          const integrityPercent =
            totalRowsInExcel === 0
              ? 100
              : Math.min(100, ((totalProcessedRows + totalRejectedRows) / totalRowsInExcel) * 100);

          const hasCaveats = totalDuplicates > 0 || totalMissingKeys > 0 || totalRejectedRows > 0;

          const batch: ImportBatch = {
            id: batchId,
            fileName: file.name,
            fileSize: file.size,
            fileType,
            periodKey: detected.periodKey,
            periodLabel: detected.periodLabel,
            uploadedAt: new Date().toISOString(),
            status: hasCaveats ? 'concluido_com_ressalvas' : 'concluido',
            sheets: workerResult.sheets.map((s) => s.stats),
            totalRowsInExcel,
            totalProcessedRows,
            totalRejectedRows,
            totalEmptyCells,
            totalDuplicates,
            totalMissingKeys,
            totalColumns,
            integrityPercent,
            durationMs: workerResult.durationMs,
            activeSheetFilter: '__ALL__',
          };

          const rawSheetsPayload = workerResult.sheets.map((s) => ({
            sheetName: s.stats.sheetName,
            headers: s.headers,
            rows: s.rows,
          }));

          await saveBatchWithRawSheets(batch, rawSheetsPayload);

          const rawDict: Record<string, { headers: string[]; rows: RawRowRecord[] }> = {};
          for (const s of rawSheetsPayload) {
            rawDict[s.sheetName] = { headers: s.headers, rows: s.rows };
          }
          nextRawMap[batch.id] = rawDict;
          importedBatches.push(batch);
        } catch (err) {
          setLastError(
            err instanceof Error
              ? `Erro ao importar "${file.name}": ${err.message}`
              : `Falha inesperada ao importar "${file.name}".`
          );
        }
      }

      setImportProgress(null);

      if (importedBatches.length > 0) {
        const updatedList = [...batches, ...importedBatches].sort((a, b) => {
          if (a.periodKey !== b.periodKey) return a.periodKey.localeCompare(b.periodKey);
          return a.uploadedAt.localeCompare(b.uploadedAt);
        });

        setRawCache((prev) => ({ ...prev, ...nextRawMap }));
        setBatches(updatedList);

        const newest = updatedList[updatedList.length - 1];
        setActiveBatchIdState(newest.id);
        if (updatedList.length >= 2) {
          setBaseBatchId(updatedList[updatedList.length - 2].id);
          setTargetBatchId(newest.id);
        } else {
          setBaseBatchId(null);
          setTargetBatchId(newest.id);
        }

        const totalImportedRows = importedBatches.reduce((sum, b) => sum + b.totalProcessedRows, 0);
        setLastNotice(
          `${importedBatches.length} ${importedBatches.length === 1 ? 'base importada' : 'bases importadas'} com sucesso (${totalImportedRows.toLocaleString('pt-BR')} registros processados, 100% preservados).`
        );
      }

      return importedBatches;
    },
    [batches]
  );

  const updateSheetManualMapping = useCallback(
    async (batchId: string, sheetName: string, manualMapping: SheetColumnMapping) => {
      const target = batches.find((b) => b.id === batchId);
      if (!target) return;
      const rawSheet = rawCache[batchId]?.[sheetName];

      const updatedSheets = target.sheets.map((sh) => {
        if (sh.sheetName !== sheetName) return sh;
        const effective = getEffectiveMapping(sh.autoMapping, manualMapping);
        const mappedSet = new Set(Object.values(effective).filter(Boolean));
        const unmappedColumns = sh.headers.filter((h) => !mappedSet.has(h));
        const pkHeader = effective.codigoImovel;

        let duplicateKeyCount = sh.duplicateKeyCount;
        let missingKeyCount = sh.missingKeyCount;

        if (rawSheet) {
          const seen = new Map<string, number>();
          let missing = 0;
          for (const row of rawSheet.rows) {
            if (!pkHeader) {
              missing++;
              continue;
            }
            const val = row.values[pkHeader];
            const k = val !== null && val !== undefined ? String(val).trim().toUpperCase() : '';
            if (!k) missing++;
            else seen.set(k, (seen.get(k) ?? 0) + 1);
          }
          let dups = 0;
          for (const c of seen.values()) {
            if (c > 1) dups += c - 1;
          }
          duplicateKeyCount = dups;
          missingKeyCount = missing;
        }

        return {
          ...sh,
          manualMapping,
          unmappedColumns,
          hasPrimaryKeyColumn: Boolean(pkHeader),
          duplicateKeyCount,
          missingKeyCount,
        };
      });

      const updatedBatch: ImportBatch = {
        ...target,
        sheets: updatedSheets,
        totalDuplicates: updatedSheets.reduce((s, sh) => s + sh.duplicateKeyCount, 0),
        totalMissingKeys: updatedSheets.reduce((s, sh) => s + sh.missingKeyCount, 0),
      };

      await updateBatchMetadata(updatedBatch);
      setBatches((prev) => prev.map((b) => (b.id === batchId ? updatedBatch : b)));
      setLastNotice(`Mapeamento da aba "${sheetName}" atualizado e camada normalizada recalculada.`);
    },
    [batches, rawCache]
  );

  const updateBatchPeriod = useCallback(
    async (batchId: string, periodKey: string, periodLabel: string) => {
      const target = batches.find((b) => b.id === batchId);
      if (!target) return;
      const updatedBatch: ImportBatch = { ...target, periodKey, periodLabel };
      await updateBatchMetadata(updatedBatch);
      setBatches((prev) =>
        prev
          .map((b) => (b.id === batchId ? updatedBatch : b))
          .sort((a, b) => {
            if (a.periodKey !== b.periodKey) return a.periodKey.localeCompare(b.periodKey);
            return a.uploadedAt.localeCompare(b.uploadedAt);
          })
      );
      setLastNotice(`Período de "${target.fileName}" atualizado para ${periodLabel}.`);
    },
    [batches]
  );

  const updateBatchSheetFilter = useCallback(
    async (batchId: string, sheetFilter: string) => {
      const target = batches.find((b) => b.id === batchId);
      if (!target) return;
      const updatedBatch: ImportBatch = { ...target, activeSheetFilter: sheetFilter };
      await updateBatchMetadata(updatedBatch);
      setBatches((prev) => prev.map((b) => (b.id === batchId ? updatedBatch : b)));
    },
    [batches]
  );

  const removeBatch = useCallback(
    async (batchId: string) => {
      await deleteBatchAndRawRows(batchId);
      setBatches((prev) => {
        const remaining = prev.filter((b) => b.id !== batchId);
        if (activeBatchId === batchId) {
          setActiveBatchIdState(remaining[remaining.length - 1]?.id ?? null);
        }
        if (remaining.length >= 2) {
          setBaseBatchId((curr) =>
            curr === batchId || !remaining.some((b) => b.id === curr)
              ? remaining[remaining.length - 2].id
              : curr
          );
          setTargetBatchId((curr) =>
            curr === batchId || !remaining.some((b) => b.id === curr)
              ? remaining[remaining.length - 1].id
              : curr
          );
        } else {
          setBaseBatchId(null);
          setTargetBatchId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      setRawCache((prev) => {
        const next = { ...prev };
        delete next[batchId];
        return next;
      });
      setLastNotice('Base removida do histórico local.');
    },
    [activeBatchId]
  );

  const resetWorkspace = useCallback(async () => {
    await clearAllData();
    setBatches([]);
    setRawCache({});
    setActiveBatchIdState(null);
    setBaseBatchId(null);
    setTargetBatchId(null);
    setFilters(DEFAULT_FILTERS);
    setSelectedRecord(null);
    setLastNotice('Todas as bases importadas foram limpas.');
  }, []);

  const getRawBatchSheets = useCallback(
    async (batchId: string) => {
      if (rawCache[batchId]) return rawCache[batchId];
      const loaded = await loadRawRowsForBatch(batchId);
      setRawCache((prev) => ({ ...prev, [batchId]: loaded }));
      return loaded;
    },
    [rawCache]
  );

  // Explicit user-triggered geocoding via OpenStreetMap Nominatim (never invents coordinates)
  const startGeocoding = useCallback(
    async (recordsToGeocode: NormalizedRecord[]) => {
      if (geocoding.active) return;

      const uniqueQueries = new Map<string, string>();
      for (const r of recordsToGeocode) {
        if (r.hasCoordinates || !r.canonicalAddress) continue;
        if (geocache.has(r.canonicalAddress)) continue;
        if (!uniqueQueries.has(r.canonicalAddress)) {
          const queryParts = [
            r.numero && r.endereco && !r.endereco.includes(r.numero)
              ? `${r.endereco}, ${r.numero}`
              : r.endereco,
            r.bairro,
            r.cidade,
            r.uf,
            r.cep,
            'Brasil',
          ].filter(Boolean);
          uniqueQueries.set(r.canonicalAddress, queryParts.join(', '));
        }
      }

      const entries = Array.from(uniqueQueries.entries());
      if (entries.length === 0) {
        setLastNotice('Nenhum endereço inédito pendente de geocodificação nos registros selecionados.');
        return;
      }

      geocodeAbortRef.current = false;
      setGeocoding({
        active: true,
        completed: 0,
        total: entries.length,
        found: 0,
        failed: 0,
        currentAddress: entries[0][1],
      });

      let found = 0;
      let failed = 0;
      const localMap = new Map(geocache);

      for (let i = 0; i < entries.length; i++) {
        if (geocodeAbortRef.current) break;
        const [canonicalAddress, query] = entries[i];

        setGeocoding({
          active: true,
          completed: i,
          total: entries.length,
          found,
          failed,
          currentAddress: query,
        });

        try {
          const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`;
          const res = await fetch(url, {
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;

          if (data && data.length > 0) {
            const entry: GeocacheEntry = {
              canonicalAddress,
              originalQuery: query,
              lat: Number(data[0].lat),
              lng: Number(data[0].lon),
              displayName: data[0].display_name,
              source: 'nominatim',
              fetchedAt: new Date().toISOString(),
            };
            await saveGeocacheEntry(entry);
            localMap.set(canonicalAddress, entry);
            found++;
          } else {
            const entry: GeocacheEntry = {
              canonicalAddress,
              originalQuery: query,
              lat: null,
              lng: null,
              source: 'failed',
              fetchedAt: new Date().toISOString(),
            };
            await saveGeocacheEntry(entry);
            localMap.set(canonicalAddress, entry);
            failed++;
          }
        } catch {
          failed++;
        }

        // Update map progressively every item
        setGeocache(new Map(localMap));

        // Respect Nominatim usage policy (~1.1s interval)
        if (i < entries.length - 1 && !geocodeAbortRef.current) {
          await new Promise((r) => setTimeout(r, 1100));
        }
      }

      setGeocoding({
        active: false,
        completed: entries.length,
        total: entries.length,
        found,
        failed,
        currentAddress: '',
      });
      setLastNotice(
        `Geocodificação finalizada: ${found} endereços localizados via OpenStreetMap${failed > 0 ? `, ${failed} não localizados` : ''}.`
      );
    },
    [geocoding.active, geocache]
  );

  const cancelGeocoding = useCallback(() => {
    geocodeAbortRef.current = true;
  }, []);

  const value: TerritoryContextValue = {
    activeModule,
    setActiveModule,
    selectedExecutiveName,
    openExecutiveProfile,
    closeExecutiveProfile,
    isInitializing,
    importProgress,
    lastError,
    clearError: () => setLastError(null),
    lastNotice,
    clearNotice: () => setLastNotice(null),
    batches,
    activeBatchId: activeBatch?.id ?? null,
    setActiveBatchId,
    baseBatchId,
    targetBatchId,
    setComparisonBatches,
    activeBatch,
    baseBatch,
    targetBatch,
    allRecordsByBatch,
    activeRecords,
    filteredRecords,
    comparison,
    kpis,
    executiveProfiles,
    portfolioSummaries,
    auditEvents,
    filterOptions,
    filters,
    setFilters,
    resetFilters,
    selectedRecord,
    openRecordDrawer,
    openRecordById,
    closeRecordDrawer,
    getRecordHistory,
    importFiles,
    updateSheetManualMapping,
    updateBatchPeriod,
    updateBatchSheetFilter,
    removeBatch,
    resetWorkspace,
    getRawBatchSheets,
    geocoding,
    startGeocoding,
    cancelGeocoding,
  };

  return <TerritoryContext.Provider value={value}>{children}</TerritoryContext.Provider>;
}

export function useTerritory(): TerritoryContextValue {
  const ctx = useContext(TerritoryContext);
  if (!ctx) throw new Error('useTerritory deve ser usado dentro de TerritoryProvider');
  return ctx;
}
