export type ModuleId =
  | 'dashboard'
  | 'movimentacoes'
  | 'performance'
  | 'mdu'
  | 'territorial'
  | 'mapa'
  | 'carteiras'
  | 'executivos'
  | 'imoveis'
  | 'comparativo'
  | 'auditoria'
  | 'relatorios'
  | 'importacao';

export type CanonicalFieldKey =
  | 'codigoImovel'
  | 'endereco'
  | 'numero'
  | 'complemento'
  | 'bairro'
  | 'cidade'
  | 'uf'
  | 'cep'
  | 'executivo'
  | 'coordenador'
  | 'carteira'
  | 'status'
  | 'regional'
  | 'tipoImovel'
  | 'latitude'
  | 'longitude'
  | 'observacoes';

export interface CanonicalFieldDef {
  key: CanonicalFieldKey;
  label: string;
  description: string;
  priority: boolean;
  aliases: string[];
}

export type SheetColumnMapping = Partial<Record<CanonicalFieldKey, string>>;

export interface SheetIntegrityStats {
  sheetName: string;
  totalRowsInExcel: number;
  headerRowNumber: number;
  dataRowCount: number;
  processedRows: number;
  rejectedRows: number;
  rejectionReasons: Array<{ rowNumber: number; reason: string }>;
  columnCount: number;
  headers: string[];
  emptyCells: number;
  duplicateKeyCount: number;
  missingKeyCount: number;
  unmappedColumns: string[];
  autoMapping: SheetColumnMapping;
  manualMapping?: SheetColumnMapping;
  hasPrimaryKeyColumn: boolean;
  processingPercent: number;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: 'xlsx' | 'xls' | 'csv';
  periodKey: string; // e.g., '2026-10'
  periodLabel: string; // e.g., 'Outubro 2026'
  uploadedAt: string;
  status: 'concluido' | 'concluido_com_ressalvas' | 'erro';
  errorMessage?: string;
  sheets: SheetIntegrityStats[];
  totalRowsInExcel: number;
  totalProcessedRows: number;
  totalRejectedRows: number;
  totalEmptyCells: number;
  totalDuplicates: number;
  totalMissingKeys: number;
  totalColumns: number;
  integrityPercent: number;
  durationMs: number;
  activeSheetFilter?: string; // If user wants to exclude a summary tab from BI (default: all)
}

export interface RawRowRecord {
  rowNumber: number; // 1-based row number in the original Excel sheet
  values: Record<string, string | number | boolean | null>;
}

export interface RawSheetChunk {
  id: string; // `${batchId}::${sheetName}::${chunkIndex}`
  batchId: string;
  sheetName: string;
  chunkIndex: number;
  headers: string[];
  rows: RawRowRecord[];
}

export interface GeocacheEntry {
  canonicalAddress: string;
  originalQuery: string;
  lat: number | null;
  lng: number | null;
  displayName?: string;
  source: 'nominatim' | 'failed';
  fetchedAt: string;
}

export interface NormalizedRecord {
  id: string; // `${batchId}::${sheetName}::${rawRowNumber}`
  batchId: string;
  sourceFileName: string;
  periodKey: string;
  periodLabel: string;
  sheetName: string;
  rawRowNumber: number;

  // Canonical fields (exact trimmed strings from raw, empty string when absent)
  codigoImovel: string;
  codigoKey: string; // uppercase normalized key for matching
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  enderecoCompleto: string;
  canonicalAddress: string;
  executivo: string;
  coordenador: string;
  carteira: string;
  status: string;
  regional: string;
  tipoImovel: string;
  observacoes: string;

  // Coordinates (NEVER invented)
  latitude: number | null;
  longitude: number | null;
  hasCoordinates: boolean;
  coordSource: 'file' | 'nominatim' | 'none';
  coordDisplayName?: string;

  // Flags derived strictly from data
  isVacant: boolean;
  isUnassigned: boolean;
  hasMissingCode: boolean;
  duplicateCountInBatch: number;
  isDuplicateInBatch: boolean;
  hasDivergence: boolean;
  divergenceReasons: string[];

  // Lossless reference to original raw row
  rawValues: Record<string, string | number | boolean | null>;
}

export type MovementType =
  | 'mantido'
  | 'transferido'
  | 'mudanca_executivo'
  | 'mudanca_carteira'
  | 'novo'
  | 'removido'
  | 'vago'
  | 'divergente';

export interface FieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface ComparisonItem {
  id: string;
  codigoKey: string;
  codigoImovel: string;
  classification: MovementType;
  categories: MovementType[]; // An item can be both mudanca_executivo and mudanca_carteira, or transferido + vago
  baseRecord: NormalizedRecord | null;
  targetRecord: NormalizedRecord | null;
  diffs: FieldDiff[];
  divergenceNotes: string[];
  enderecoCompleto: string;
  cidade: string;
  uf: string;
  executivoAntes: string;
  executivoDepois: string;
  carteiraAntes: string;
  carteiraDepois: string;
  coordenadorAntes: string;
  coordenadorDepois: string;
  statusAntes: string;
  statusDepois: string;
}

export interface ComparisonResult {
  baseBatchId: string;
  basePeriodLabel: string;
  baseFileName: string;
  targetBatchId: string;
  targetPeriodLabel: string;
  targetFileName: string;
  items: ComparisonItem[];
  counts: {
    totalComparados: number;
    mantidos: number;
    transferidos: number;
    mudancaExecutivo: number;
    mudancaCarteira: number;
    novos: number;
    removidos: number;
    vagos: number;
    divergentes: number;
    semChaveBase: number;
    semChaveTarget: number;
  };
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  periodLabel: string;
  comparisonPair?: string;
  type:
    | 'transferencia'
    | 'mudanca_executivo'
    | 'mudanca_carteira'
    | 'novo_imovel'
    | 'removido'
    | 'vago'
    | 'divergencia_cadastral'
    | 'duplicidade'
    | 'chave_ausente'
    | 'sem_coordenada';
  severity: 'alta' | 'media' | 'baixa' | 'info';
  codigoImovel: string;
  descricao: string;
  campo?: string;
  valorAnterior?: string;
  valorAtual?: string;
  origem: string;
  recordRefId?: string;
}

export interface ExecutiveProfile {
  name: string;
  coordenadores: string[];
  carteiras: string[];
  totalImoveis: number;
  imoveisUnicos: number;
  enderecosUnicos: number;
  cidades: string[];
  ufs: string[];
  vagos: number;
  divergencias: number;
  comCoordenadas: number;
  recebidos: number;
  transferidos: number;
  novos: number;
  removidos: number;
  records: NormalizedRecord[];
  movimentacoes: ComparisonItem[];
}

export interface PortfolioSummary {
  name: string;
  totalImoveis: number;
  imoveisUnicos: number;
  enderecosUnicos: number;
  executivos: string[];
  coordenadores: string[];
  cidades: string[];
  vagos: number;
  semResponsavel: number;
  divergencias: number;
  recebidos: number;
  transferidos: number;
  novos: number;
  removidos: number;
  records: NormalizedRecord[];
}

export interface GlobalFilters {
  search: string;
  cidade: string;
  uf: string;
  executivo: string;
  coordenador: string;
  carteira: string;
  regional: string;
  statusFilter: string;
}

export interface DashboardKPIs {
  totalRegistros: number;
  imoveisUnicos: number;
  enderecosUnicos: number;
  executivos: number;
  carteiras: number;
  cidades: number;
  transferidos: number;
  novos: number;
  semResponsavel: number;
  divergencias: number;
  vagos: number;
  removidos: number;
  comCoordenadas: number;
  semCoordenadas: number;
  duplicidades: number;
}
