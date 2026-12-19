import { ImportBatch, NormalizedRecord } from '../types/territory';
import { normalizeHeaderKey, normalizeText } from '../utils/formatters';

export type TotalCondominiosMode = 'unique_code' | 'row_count' | 'column_sum';
export type ConversionMode =
  | 'condominios_venda_sobre_total'
  | 'vendas_sobre_total'
  | 'column_avg'
  | 'none';

export interface CommercialFieldConfig {
  totalCondominiosMode: TotalCondominiosMode;
  totalCondominiosCol: string; // Used when mode === 'column_sum'
  condominiosComVendaCol: string; // Numeric or truthy flag column (optional)
  qtdVendasCol: string; // Numeric quantity of sales column (optional, NEVER confused with condominios)
  conversaoCol: string; // Existing conversion column (optional, used if conversionMode === 'column_avg')
  conversionMode: ConversionMode;
  canalCol: string; // Optional channel column
  extraMetricCols: string[]; // Additional numeric commercial columns from raw sheet
  // If user configured condominiosComVendaCol as text/status, we treat positive markers strictly
  configuredManually: boolean;
}

export interface DetectedFieldCatalog {
  allHeaders: string[];
  numericHeaders: string[];
  categoricalHeaders: string[];
  autoConfig: CommercialFieldConfig;
  detectedLabels: string[];
}

export interface PerformanceEntityRow {
  key: string;
  coordenador: string;
  executivo: string;
  carteira: string;
  totalCondominios: number;
  condominiosComVenda: number;
  qtdVendas: number;
  conversaoPct: number | null; // Null when denominator is 0 or no metric is mapped
  extraMetrics: Record<string, number>;
  records: NormalizedRecord[];
  saleRecords: NormalizedRecord[];
  hasSalesData: boolean;
}

export interface CoordinatorSubtotalRow {
  coordenador: string;
  totalCondominios: number;
  condominiosComVenda: number;
  qtdVendas: number;
  conversaoPct: number | null;
  extraMetrics: Record<string, number>;
  rows: PerformanceEntityRow[];
}

export interface PerformanceComputationResult {
  config: CommercialFieldConfig;
  formulaDescription: string;
  hasCondominiosVendaMetric: boolean;
  hasQtdVendasMetric: boolean;
  hasConversionMetric: boolean;
  totals: {
    totalCondominios: number;
    condominiosComVenda: number;
    qtdVendas: number;
    conversaoPct: number | null;
    extraMetrics: Record<string, number>;
    recordsCount: number;
  };
  byCoordinator: PerformanceEntityRow[];
  byExecutive: PerformanceEntityRow[];
  matrixRows: PerformanceEntityRow[];
  coordinatorSubtotals: CoordinatorSubtotalRow[];
  filterOptions: {
    coordenadores: string[];
    executivos: string[];
    cidades: string[];
    carteiras: string[];
    canais: string[];
  };
}

export interface PerformanceFilters {
  coordenador: string;
  executivo: string;
  cidade: string;
  carteira: string;
  canal: string;
  indicador: string; // 'conversao' | 'totalCondominios' | 'condominiosComVenda' | 'qtdVendas' | `extra:${col}`
}

export function parseNumericValue(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = String(value).trim();
  if (!raw) return null;
  // Strip currency / % / spaces
  let cleaned = raw.replace(/[R$%\s]/g, '');
  // Handle pt-BR format: 1.234,56 -> 1234.56
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

const POSITIVE_MARKERS = new Set([
  'SIM',
  'S',
  'YES',
  'Y',
  'TRUE',
  '1',
  'ATIVO',
  'COM VENDA',
  'VENDIDO',
  'FECHADO',
  'CONVERTIDO',
  'POSITIVADO',
  'OK',
]);

export function isTruthySaleFlag(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  if (typeof value === 'boolean') return value;
  const num = parseNumericValue(value);
  if (num !== null) return num > 0;
  const norm = normalizeText(value);
  if (!norm) return false;
  if (norm === 'NAO' || norm === 'N' || norm === 'NO' || norm === '0' || norm === 'SEM VENDA' || norm === 'FALSE') {
    return false;
  }
  return POSITIVE_MARKERS.has(norm) || norm.includes('COM VENDA') || norm.includes('POSITIV');
}

export function detectCommercialFields(
  batch: ImportBatch | null,
  records: NormalizedRecord[]
): DetectedFieldCatalog {
  const headerSet = new Set<string>();
  if (batch) {
    for (const sh of batch.sheets) {
      if (
        batch.activeSheetFilter &&
        batch.activeSheetFilter !== '__ALL__' &&
        batch.activeSheetFilter !== sh.sheetName
      ) {
        continue;
      }
      for (const h of sh.headers) headerSet.add(h);
    }
  }
  const sampleLimit = Math.min(records.length, 300);
  for (let i = 0; i < sampleLimit; i++) {
    for (const k of Object.keys(records[i].rawValues)) {
      headerSet.add(k);
    }
  }

  const allHeaders = Array.from(headerSet);
  const numericHeaders: string[] = [];
  const categoricalHeaders: string[] = [];

  for (const h of allHeaders) {
    let nonEmpty = 0;
    let numericCount = 0;
    for (let i = 0; i < sampleLimit; i++) {
      const val = records[i].rawValues[h];
      if (val === null || val === undefined || val === '') continue;
      nonEmpty++;
      if (parseNumericValue(val) !== null) numericCount++;
    }
    if (nonEmpty > 0 && numericCount / nonEmpty >= 0.7) {
      numericHeaders.push(h);
    } else if (nonEmpty > 0) {
      categoricalHeaders.push(h);
    }
  }

  // Strict auto-detection aliases (only exact/high-confidence commercial matches)
  const normMap = allHeaders.map((h) => ({ raw: h, norm: normalizeHeaderKey(h) }));

  const findHeader = (patterns: RegExp[], requireNumeric = false): string => {
    const pool = requireNumeric
      ? normMap.filter((n) => numericHeaders.includes(n.raw))
      : normMap;
    for (const pat of patterns) {
      const found = pool.find((n) => pat.test(n.norm));
      if (found) return found.raw;
    }
    return '';
  };

  const totalCondominiosCol = findHeader(
    [
      /^(QTD|QTDE|QUANTIDADE|TOTAL|NUM|NR)_?(CONDOMINIOS?|IMOVEIS|PREDIOS|MDU)$/,
      /^TOTAL_?COND/,
      /^QTD_?COND/,
    ],
    true
  );

  const condominiosComVendaCol = findHeader([
    /(COND|CONDOMINIO|IMOVEL|PREDIO|MDU).*COM.*VENDA/,
    /(COND|CONDOMINIO|IMOVEL).*VENDA/,
    /^COND_?C_?VENDA$/,
    /^COM_?VENDA$/,
    /^POSITIVAD/,
    /^TEM_?VENDA$/,
    /^FLAG_?VENDA$/,
  ]);

  const qtdVendasCol = findHeader(
    [
      /^(QTD|QTDE|QUANTIDADE|TOTAL|NUM|NR|VOLUME)_?VENDAS?$/,
      /^VENDAS(_?TOTAL|_?QTD|_?MES|_?REALIZADAS)?$/,
      /^GROSS_?ADD/,
      /^INSTALACOES$/,
      /^QTD_?INSTAL/,
      /^CONTRATOS$/,
    ],
    true
  );

  const conversaoCol = findHeader(
    [
      /CONVERSAO/,
      /TX_?CONV/,
      /TAXA_?CONV/,
      /PCT_?VENDA/,
      /PERC_?VENDA/,
      /^%?_?ATING/,
      /PENETRACAO/,
    ],
    true
  );

  const canalCol = findHeader([/^CANAL$/, /^NOME_?CANAL$/, /^TIPO_?CANAL$/, /CANAL_?VENDA/]);

  const detectedLabels: string[] = [];
  if (totalCondominiosCol) detectedLabels.push(`Total condomínios: ${totalCondominiosCol}`);
  if (condominiosComVendaCol) detectedLabels.push(`Condomínios c/ venda: ${condominiosComVendaCol}`);
  if (qtdVendasCol) detectedLabels.push(`Qtd. vendas: ${qtdVendasCol}`);
  if (conversaoCol) detectedLabels.push(`Conversão: ${conversaoCol}`);
  if (canalCol) detectedLabels.push(`Canal: ${canalCol}`);

  const totalCondominiosMode: TotalCondominiosMode = totalCondominiosCol
    ? 'column_sum'
    : 'unique_code';

  let conversionMode: ConversionMode = 'none';
  if (condominiosComVendaCol) {
    conversionMode = 'condominios_venda_sobre_total';
  } else if (qtdVendasCol) {
    conversionMode = 'condominios_venda_sobre_total';
  } else if (conversaoCol) {
    conversionMode = 'column_avg';
  }

  return {
    allHeaders,
    numericHeaders,
    categoricalHeaders,
    autoConfig: {
      totalCondominiosMode,
      totalCondominiosCol,
      condominiosComVendaCol,
      qtdVendasCol,
      conversaoCol,
      conversionMode,
      canalCol,
      extraMetricCols: [],
      configuredManually: false,
    },
    detectedLabels,
  };
}

export function getSavedConfigKey(batch: ImportBatch | null): string {
  if (!batch) return 'claro_perf_cfg_default';
  const sig = batch.sheets
    .map((s) => `${s.sheetName}:${s.headers.join('|')}`)
    .join(';;')
    .slice(0, 180);
  return `claro_perf_cfg_v1_${sig}`;
}

export function loadSavedPerformanceConfig(batch: ImportBatch | null): CommercialFieldConfig | null {
  try {
    const raw = localStorage.getItem(getSavedConfigKey(batch));
    if (!raw) return null;
    return JSON.parse(raw) as CommercialFieldConfig;
  } catch {
    return null;
  }
}

export function savePerformanceConfig(batch: ImportBatch | null, cfg: CommercialFieldConfig): void {
  try {
    localStorage.setItem(getSavedConfigKey(batch), JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function getFormulaDocumentation(cfg: CommercialFieldConfig): string {
  const denomDesc =
    cfg.totalCondominiosMode === 'column_sum' && cfg.totalCondominiosCol
      ? `Soma(${cfg.totalCondominiosCol})`
      : cfg.totalCondominiosMode === 'row_count'
      ? 'Contagem de registros'
      : 'Imóveis/Condomínios únicos (COD_IMOVEL)';

  if (cfg.conversionMode === 'condominios_venda_sobre_total') {
    if (cfg.condominiosComVendaCol) {
      return `Conversão (%) = (Condomínios com venda [${cfg.condominiosComVendaCol}] ÷ ${denomDesc}) × 100`;
    }
    if (cfg.qtdVendasCol) {
      return `Conversão (%) = (Condomínios com ${cfg.qtdVendasCol} > 0 ÷ ${denomDesc}) × 100`;
    }
    return 'Nenhum campo de venda associado ainda. Configure em "Configurar campos" para calcular conversão real.';
  }
  if (cfg.conversionMode === 'vendas_sobre_total' && cfg.qtdVendasCol) {
    return `Conversão / Índice (%) = (Soma(${cfg.qtdVendasCol}) ÷ ${denomDesc}) × 100`;
  }
  if (cfg.conversionMode === 'column_avg' && cfg.conversaoCol) {
    return `Conversão (%) = Média simples da coluna original [${cfg.conversaoCol}]`;
  }
  return 'Nenhuma fórmula de conversão configurada. Associe um campo de venda em "Configurar campos".';
}

function aggregateBucket(
  key: string,
  coordenador: string,
  executivo: string,
  carteira: string,
  records: NormalizedRecord[],
  cfg: CommercialFieldConfig
): PerformanceEntityRow {
  const uniqueCodes = new Set<string>();
  let totalCondSum = 0;
  let condComVendaSum = 0;
  let isNumericCondVenda = false;
  let qtdVendasSum = 0;
  let convSum = 0;
  let convCount = 0;
  const saleRecords: NormalizedRecord[] = [];
  const extraMetrics: Record<string, number> = {};

  for (const col of cfg.extraMetricCols) {
    extraMetrics[col] = 0;
  }

  // Detect whether condominiosComVendaCol holds counts > 1 (numeric sum) or flags (0/1/SIM/NAO)
  if (cfg.condominiosComVendaCol) {
    for (let i = 0; i < Math.min(records.length, 50); i++) {
      const n = parseNumericValue(records[i].rawValues[cfg.condominiosComVendaCol]);
      if (n !== null && n > 1) {
        isNumericCondVenda = true;
        break;
      }
    }
  }

  for (const r of records) {
    if (r.codigoKey) uniqueCodes.add(r.codigoKey);

    if (cfg.totalCondominiosMode === 'column_sum' && cfg.totalCondominiosCol) {
      const n = parseNumericValue(r.rawValues[cfg.totalCondominiosCol]);
      if (n !== null) totalCondSum += n;
    }

    let hasSaleInRow = false;
    if (cfg.qtdVendasCol) {
      const n = parseNumericValue(r.rawValues[cfg.qtdVendasCol]);
      if (n !== null) {
        qtdVendasSum += n;
        if (n > 0) hasSaleInRow = true;
      }
    }

    if (cfg.condominiosComVendaCol) {
      const rawVal = r.rawValues[cfg.condominiosComVendaCol];
      if (isNumericCondVenda) {
        const n = parseNumericValue(rawVal);
        if (n !== null && n > 0) {
          condComVendaSum += n;
          hasSaleInRow = true;
        }
      } else if (isTruthySaleFlag(rawVal)) {
        condComVendaSum += 1;
        hasSaleInRow = true;
      }
    } else if (cfg.qtdVendasCol && hasSaleInRow) {
      // Derive strictly from rows where mapped sales qty > 0 (NEVER summing sales qty as condomínios!)
      condComVendaSum += 1;
    }

    if (hasSaleInRow) {
      saleRecords.push(r);
    }

    if (cfg.conversaoCol) {
      const n = parseNumericValue(r.rawValues[cfg.conversaoCol]);
      if (n !== null) {
        // If column contains 0..1 ratio values without %, scale carefully? No — keep exact raw unless user sees it
        convSum += n;
        convCount++;
      }
    }

    for (const col of cfg.extraMetricCols) {
      const n = parseNumericValue(r.rawValues[col]);
      if (n !== null) extraMetrics[col] += n;
    }
  }

  const totalCondominios =
    cfg.totalCondominiosMode === 'column_sum' && cfg.totalCondominiosCol
      ? totalCondSum
      : cfg.totalCondominiosMode === 'row_count'
      ? records.length
      : uniqueCodes.size || records.length;

  let conversaoPct: number | null = null;
  if (cfg.conversionMode === 'condominios_venda_sobre_total' && (cfg.condominiosComVendaCol || cfg.qtdVendasCol)) {
    conversaoPct = totalCondominios > 0 ? (condComVendaSum / totalCondominios) * 100 : null;
  } else if (cfg.conversionMode === 'vendas_sobre_total' && cfg.qtdVendasCol) {
    conversaoPct = totalCondominios > 0 ? (qtdVendasSum / totalCondominios) * 100 : null;
  } else if (cfg.conversionMode === 'column_avg' && cfg.conversaoCol && convCount > 0) {
    const avg = convSum / convCount;
    conversaoPct = avg;
  }

  return {
    key,
    coordenador,
    executivo,
    carteira,
    totalCondominios,
    condominiosComVenda: condComVendaSum,
    qtdVendas: qtdVendasSum,
    conversaoPct,
    extraMetrics,
    records,
    saleRecords,
    hasSalesData: Boolean(cfg.condominiosComVendaCol || cfg.qtdVendasCol || cfg.conversaoCol),
  };
}

export function computeCommercialPerformance(
  records: NormalizedRecord[],
  cfg: CommercialFieldConfig,
  filters: PerformanceFilters
): PerformanceComputationResult {
  const coordSet = new Set<string>();
  const execSet = new Set<string>();
  const citySet = new Set<string>();
  const cartSet = new Set<string>();
  const canalSet = new Set<string>();

  for (const r of records) {
    coordSet.add(r.coordenador || 'Sem coordenador');
    execSet.add(r.isUnassigned ? 'Sem responsável' : r.executivo);
    if (r.cidade) citySet.add(r.cidade);
    cartSet.add(r.carteira || 'Sem carteira');
    if (cfg.canalCol) {
      const cVal = r.rawValues[cfg.canalCol];
      if (cVal !== null && cVal !== undefined && String(cVal).trim() !== '') {
        canalSet.add(String(cVal).trim());
      }
    }
  }

  const filtered = records.filter((r) => {
    const coord = r.coordenador || 'Sem coordenador';
    const exec = r.isUnassigned ? 'Sem responsável' : r.executivo;
    const cart = r.carteira || 'Sem carteira';
    if (filters.coordenador && coord !== filters.coordenador) return false;
    if (filters.executivo && exec !== filters.executivo) return false;
    if (filters.cidade && r.cidade !== filters.cidade) return false;
    if (filters.carteira && cart !== filters.carteira) return false;
    if (filters.canal && cfg.canalCol) {
      const cVal = String(r.rawValues[cfg.canalCol] ?? '').trim();
      if (cVal !== filters.canal) return false;
    }
    return true;
  });

  // Group by Coordinator
  const coordGroups = new Map<string, NormalizedRecord[]>();
  const execGroups = new Map<string, { coord: string; recs: NormalizedRecord[] }>();
  const matrixGroups = new Map<
    string,
    { coord: string; exec: string; cart: string; recs: NormalizedRecord[] }
  >();

  for (const r of filtered) {
    const coord = r.coordenador || 'Sem coordenador';
    const exec = r.isUnassigned ? 'Sem responsável' : r.executivo;
    const cart = r.carteira || 'Sem carteira';

    const cList = coordGroups.get(coord) ?? [];
    cList.push(r);
    coordGroups.set(coord, cList);

    const eEntry = execGroups.get(exec) ?? { coord, recs: [] };
    eEntry.recs.push(r);
    execGroups.set(exec, eEntry);

    const mKey = `${coord}||${exec}||${cart}`;
    const mEntry = matrixGroups.get(mKey) ?? { coord, exec, cart, recs: [] };
    mEntry.recs.push(r);
    matrixGroups.set(mKey, mEntry);
  }

  const byCoordinator = Array.from(coordGroups.entries()).map(([coord, recs]) =>
    aggregateBucket(`coord::${coord}`, coord, '', '', recs, cfg)
  );

  const byExecutive = Array.from(execGroups.entries()).map(([exec, info]) =>
    aggregateBucket(`exec::${exec}`, info.coord, exec, '', info.recs, cfg)
  );

  const matrixRows = Array.from(matrixGroups.entries()).map(([mKey, info]) =>
    aggregateBucket(mKey, info.coord, info.exec, info.cart, info.recs, cfg)
  );

  // Coordinator subtotals built from matrixRows
  const subtotalMap = new Map<string, PerformanceEntityRow[]>();
  for (const row of matrixRows) {
    const list = subtotalMap.get(row.coordenador) ?? [];
    list.push(row);
    subtotalMap.set(row.coordenador, list);
  }

  const coordinatorSubtotals: CoordinatorSubtotalRow[] = Array.from(subtotalMap.entries()).map(
    ([coord, mRows]) => {
      const allRecs = coordGroups.get(coord) ?? [];
      const agg = aggregateBucket(`sub::${coord}`, coord, '', '', allRecs, cfg);
      return {
        coordenador: coord,
        totalCondominios: agg.totalCondominios,
        condominiosComVenda: agg.condominiosComVenda,
        qtdVendas: agg.qtdVendas,
        conversaoPct: agg.conversaoPct,
        extraMetrics: agg.extraMetrics,
        rows: mRows,
      };
    }
  );

  const grandAgg = aggregateBucket('grand::all', 'TOTAL', '', '', filtered, cfg);

  return {
    config: cfg,
    formulaDescription: getFormulaDocumentation(cfg),
    hasCondominiosVendaMetric: Boolean(cfg.condominiosComVendaCol || cfg.qtdVendasCol),
    hasQtdVendasMetric: Boolean(cfg.qtdVendasCol),
    hasConversionMetric: grandAgg.conversaoPct !== null,
    totals: {
      totalCondominios: grandAgg.totalCondominios,
      condominiosComVenda: grandAgg.condominiosComVenda,
      qtdVendas: grandAgg.qtdVendas,
      conversaoPct: grandAgg.conversaoPct,
      extraMetrics: grandAgg.extraMetrics,
      recordsCount: filtered.length,
    },
    byCoordinator,
    byExecutive,
    matrixRows,
    coordinatorSubtotals,
    filterOptions: {
      coordenadores: Array.from(coordSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      executivos: Array.from(execSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      cidades: Array.from(citySet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      carteiras: Array.from(cartSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      canais: Array.from(canalSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    },
  };
}
