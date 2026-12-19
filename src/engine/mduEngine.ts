import { ImportBatch, RawRowRecord } from '../types/territory';
import { normalizeHeaderKey, normalizeText } from '../utils/formatters';
import { isUnassignedExecutive } from '../utils/columnMatcher';
import { parseNumericValue } from './commercialPerformanceEngine';

export const EXPECTED_MDU_SHEETS = [
  'VisãoGráfica',
  'Painel_VD_Carteira',
  'EQUIPE ABC',
  'Endereços c 4 ou + vendas',
  'Base_Geral_ND_VendaEquipePremiu',
  'Base_Geral_ND_MDU',
  'Total_Condomínio_Venda',
  'CarteiraExecutivos_Premium',
  'AUX',
] as const;

export type MduEventType = 'VENDA_BRUTA' | 'INSTALACAO' | 'OUTRO';

export type MduConfrontationStatus =
  | 'VENDA REGULAR'
  | 'VENDA FORA DA CARTEIRA'
  | 'CONDOMÍNIO VAGO'
  | 'LOGIN NÃO IDENTIFICADO'
  | 'DIVERGÊNCIA CADASTRAL'
  | 'NECESSITA AUDITORIA';

export const MDU_STATUS_LIST: MduConfrontationStatus[] = [
  'VENDA REGULAR',
  'VENDA FORA DA CARTEIRA',
  'CONDOMÍNIO VAGO',
  'LOGIN NÃO IDENTIFICADO',
  'DIVERGÊNCIA CADASTRAL',
  'NECESSITA AUDITORIA',
];

export interface MduSheetStatus {
  expectedName: string;
  matchedName: string | null;
  rowCount: number;
  columnCount: number;
  found: boolean;
}

export interface MduLoginEntry {
  login: string;
  loginKey: string;
  nomeVendedor: string;
  coordenador: string;
  equipe: string;
  sourceSheet: string;
  sourceRow: number;
}

export interface MduPortfolioEntry {
  cdImovel: string;
  cdImovelKey: string;
  condominioNome: string;
  endereco: string;
  nrCep: string;
  cidade: string;
  executivoResponsavel: string;
  coordenador: string;
  isVacant: boolean;
  hasConflict: boolean;
  conflictReason?: string;
  sourceSheet: string;
  sourceRow: number;
  rawValues: Record<string, string | number | boolean | null>;
}

export interface MduSaleRecord {
  id: string;
  sourceSheet: string;
  sourceRow: number;
  isPremiumSource: boolean;
  isPremiumChannel: boolean;

  cdImovel: string;
  cdImovelKey: string;
  condominioNome: string;
  endereco: string;
  nrCep: string;
  cidade: string;

  executivoResponsavel: string;
  coordenador: string;
  coordenadorCarteira: string;

  cdLoginVendedor: string;
  loginKey: string;
  vendedorIdentificado: string; // Empty string if login not found in trusted table (NEVER guessed)
  loginSourceSheet?: string;

  nrContrato: string;
  dtVendaRaw: string;
  dtVendaIso: string; // YYYY-MM-DD when parseable
  dtVendaDisplay: string; // DD/MM/YYYY when parseable

  nmIndicadorNegocio: string;
  eventType: MduEventType;
  produtoAtual: string;
  nmCanalVendaGrupo: string;
  nmCanalVendaSubgrupo: string;
  qt: number;
  qtIsExplicit: boolean;

  // Duplicate / nature diagnostics (NEVER silently deleted)
  isDuplicateExact: boolean;
  contractMultiProductCount: number;

  // Confrontation classification
  status: MduConfrontationStatus;
  statusNote: string;
  isConflict: boolean;

  portfolioRef: MduPortfolioEntry | null;
  rawValues: Record<string, string | number | boolean | null>;
}

export interface MduAggregatedItem {
  name: string;
  vendasBrutas: number;
  instalacoes: number;
  outros: number;
  contratosUnicos: number;
  condominiosUnicos: number;
  registros: number;
  vendasPremium: number;
  conflitos: number;
  conversaoPct: number | null;
}

export interface MduCondoHistory {
  cdImovel: string;
  cdImovelKey: string;
  condominioNome: string;
  enderecoCompleto: string;
  nrCep: string;
  cidade: string;
  responsavelCadastrado: string;
  coordenador: string;
  isVacant: boolean;
  portfolioRef: MduPortfolioEntry | null;
  sales: MduSaleRecord[];
  contratosUnicos: string[];
  vendedoresIdentificados: string[];
  loginsUtilizados: string[];
  datasVendas: string[];
  produtos: string[];
  canais: string[];
  vendasBrutas: number;
  instalacoes: number;
  divergencias: MduSaleRecord[];
}

export interface MduKPIs {
  totalImoveis: number;
  totalCondominios: number;
  totalContratos: number;
  vendasBrutas: number;
  instalacoes: number;
  executivosVendedores: number;
  coordenadores: number;
  condominiosComVendas: number;
  condominiosSemVendas: number;
  vendasPremium: number;
  vendasOutrosCanais: number;
  divergenciasAtribuicao: number;
  // Conflict center KPIs
  vendasForaCarteira: number;
  imoveisEmConflito: number;
  executivosEnvolvidosConflito: number;
  loginsNaoIdentificados: number;
  imoveisVagosConflito: number;
  ocorrenciasPendentes: number;
  // Status distribution
  statusCounts: Record<MduConfrontationStatus, number>;
  // Duplicate diagnostics
  duplicidadesExatas: number;
  contratosMultiProdutos: number;
}

export interface MduDatasetResult {
  batchId: string;
  fileName: string;
  periodLabel: string;
  portfolioSourceLabel: string;
  sheetStatuses: MduSheetStatus[];
  otherSheetsSummary: Array<{ sheetName: string; rowCount: number; columnCount: number }>;
  loginLookup: MduLoginEntry[];
  sales: MduSaleRecord[];
  conflicts: MduSaleRecord[];
  condoList: MduCondoHistory[];
  condoMap: Record<string, MduCondoHistory>;
  kpis: MduKPIs;
  byCoordinator: MduAggregatedItem[];
  byExecutive: MduAggregatedItem[];
  byCity: MduAggregatedItem[];
  byChannel: MduAggregatedItem[];
  byCondo: MduAggregatedItem[];
  dailyEvolution: Array<{ date: string; label: string; vendasBrutas: number; instalacoes: number }>;
  unmatchedSheetCount: number;
  calculationRules: string[];
}

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

function normSheet(name: string): string {
  return normalizeText(name).replace(/\s+/g, '');
}

function findSheetKey(
  rawSheets: Record<string, { headers: string[]; rows: RawRowRecord[] }>,
  expected: string
): string | null {
  const target = normSheet(expected);
  const keys = Object.keys(rawSheets);
  const exact = keys.find((k) => normSheet(k) === target);
  if (exact) return exact;
  // Substring fallback (e.g., Excel truncating sheet names to 31 chars)
  const partial = keys.find((k) => {
    const nk = normSheet(k);
    return nk.includes(target.slice(0, 18)) || target.includes(nk.slice(0, 18));
  });
  return partial ?? null;
}

function findHeader(headers: string[], exactAliases: string[], containsAliases: string[] = []): string | null {
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeaderKey(h) }));
  for (const alias of exactAliases) {
    const match = normalized.find((n) => n.norm === alias);
    if (match) return match.raw;
  }
  for (const alias of containsAliases) {
    const match = normalized.find((n) => n.norm.includes(alias));
    if (match) return match.raw;
  }
  return null;
}

function cellStr(row: RawRowRecord['values'], header: string | null): string {
  if (!header) return '';
  const v = row[header];
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

function parseExcelOrTextDate(raw: unknown): { iso: string; display: string; rawStr: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { iso: '', display: '', rawStr: '' };
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return { iso: `${y}-${m}-${d}`, display: `${d}/${m}/${y}`, rawStr: `${y}-${m}-${d}` };
  }
  if (typeof raw === 'number' && raw > 30000 && raw < 60000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return { iso: `${y}-${m}-${d}`, display: `${d}/${m}/${y}`, rawStr: String(raw) };
  }
  const s = String(raw).trim();
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return { iso: `${y}-${m}-${d}`, display: `${d}/${m}/${y}`, rawStr: s };
  }
  const brMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (brMatch) {
    const d = brMatch[1].padStart(2, '0');
    const m = brMatch[2].padStart(2, '0');
    const y = brMatch[3];
    return { iso: `${y}-${m}-${d}`, display: `${d}/${m}/${y}`, rawStr: s };
  }
  return { iso: '', display: s, rawStr: s };
}

function classifyEventType(indicador: string): MduEventType {
  const n = normalizeText(indicador);
  if (!n) return 'OUTRO';
  if (n.includes('INSTAL')) return 'INSTALACAO';
  if (n.includes('VENDA') && (n.includes('BRUTA') || n.includes('NOV') || n.includes('ATIV') || !n.includes('INSTAL'))) {
    return 'VENDA_BRUTA';
  }
  if (n.includes('GROSS') || n.includes('BL') || n.includes('ADESAO')) return 'VENDA_BRUTA';
  return 'OUTRO';
}

function normalizeCodeKey(code: string): string {
  if (!code) return '';
  return normalizeText(code).replace(/\s+/g, '');
}

function normalizeLoginKey(login: string): string {
  if (!login) return '';
  return login.trim().toUpperCase().replace(/\s+/g, '');
}

function normalizeExecComparable(name: string): string {
  if (!name || isUnassignedExecutive(name)) return '';
  return normalizeText(name);
}

// ------------------------------------------------------------
// Manual Login Override Persistence (localStorage)
// ------------------------------------------------------------
const LOGIN_OVERRIDES_STORAGE_KEY = 'claro_mdu_login_overrides_v1';

export function loadLoginOverrides(): Record<string, { nomeVendedor: string; coordenador?: string }> {
  try {
    const raw = localStorage.getItem(LOGIN_OVERRIDES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, { nomeVendedor: string; coordenador?: string }>) : {};
  } catch {
    return {};
  }
}

export function saveLoginOverride(login: string, nomeVendedor: string, coordenador = ''): void {
  const key = normalizeLoginKey(login);
  if (!key) return;
  const current = loadLoginOverrides();
  if (!nomeVendedor.trim()) {
    delete current[key];
  } else {
    current[key] = { nomeVendedor: nomeVendedor.trim(), coordenador: coordenador.trim() };
  }
  try {
    localStorage.setItem(LOGIN_OVERRIDES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore quota error
  }
}

// ------------------------------------------------------------
// Main Engine
// ------------------------------------------------------------

export function buildMduDataset(
  batch: ImportBatch,
  rawSheets: Record<string, { headers: string[]; rows: RawRowRecord[] }>,
  referencePortfolioBatch?: {
    fileName: string;
    periodLabel: string;
    rawSheets: Record<string, { headers: string[]; rows: RawRowRecord[] }>;
  } | null
): MduDatasetResult {
  const sheetStatuses: MduSheetStatus[] = EXPECTED_MDU_SHEETS.map((expectedName) => {
    const matched = findSheetKey(rawSheets, expectedName);
    const payload = matched ? rawSheets[matched] : null;
    return {
      expectedName,
      matchedName: matched,
      rowCount: payload?.rows.length ?? 0,
      columnCount: payload?.headers.length ?? 0,
      found: Boolean(matched),
    };
  });

  const matchedSet = new Set(sheetStatuses.map((s) => s.matchedName).filter(Boolean));
  const otherSheetsSummary = Object.entries(rawSheets)
    .filter(([name]) => !matchedSet.has(name))
    .map(([sheetName, payload]) => ({
      sheetName,
      rowCount: payload.rows.length,
      columnCount: payload.headers.length,
    }));

  // 1. Build Trusted Login -> Seller Lookup Table from AUX, EQUIPE ABC, CarteiraExecutivos_Premium
  const loginMap = new Map<string, MduLoginEntry>();
  const manualOverrides = loadLoginOverrides();

  const loginSourceCandidates = [
    findSheetKey(rawSheets, 'AUX'),
    findSheetKey(rawSheets, 'EQUIPE ABC'),
    findSheetKey(rawSheets, 'CarteiraExecutivos_Premium'),
  ].filter(Boolean) as string[];

  for (const sName of loginSourceCandidates) {
    const sheet = rawSheets[sName];
    if (!sheet || sheet.rows.length === 0) continue;

    const loginCol = findHeader(
      sheet.headers,
      ['CD_LOGIN_VENDEDOR', 'LOGIN_VENDEDOR', 'CD_LOGIN', 'LOGIN', 'MATRICULA', 'ID_VENDEDOR', 'USUARIO', 'USER'],
      ['LOGIN']
    );
    const nameCol = findHeader(
      sheet.headers,
      [
        'NM_VENDEDOR',
        'NOME_VENDEDOR',
        'VENDEDOR',
        'EXECUTIVO',
        'NOME_EXECUTIVO',
        'NM_EXECUTIVO',
        'COLABORADOR',
        'NOME',
        'CONSULTOR',
        'REPRESENTANTE',
      ],
      ['VENDEDOR', 'EXECUTIVO', 'NOME']
    );
    const coordCol = findHeader(
      sheet.headers,
      ['COORDENADOR', 'NM_COORDENADOR', 'NOME_COORDENADOR', 'COORD', 'GERENTE', 'SUPERVISOR'],
      ['COORDENADOR']
    );
    const teamCol = findHeader(
      sheet.headers,
      ['EQUIPE', 'CARTEIRA', 'CANAL', 'SEGMENTO', 'TIME', 'AREA'],
      ['EQUIPE', 'CARTEIRA']
    );

    if (!loginCol || !nameCol) continue;

    for (const row of sheet.rows) {
      const loginRaw = cellStr(row.values, loginCol);
      const nameRaw = cellStr(row.values, nameCol);
      const key = normalizeLoginKey(loginRaw);
      if (!key || !nameRaw || isUnassignedExecutive(nameRaw)) continue;
      if (!loginMap.has(key)) {
        loginMap.set(key, {
          login: loginRaw,
          loginKey: key,
          nomeVendedor: nameRaw,
          coordenador: cellStr(row.values, coordCol),
          equipe: cellStr(row.values, teamCol),
          sourceSheet: sName,
          sourceRow: row.rowNumber,
        });
      }
    }
  }

  // Apply explicit user overrides
  for (const [k, ov] of Object.entries(manualOverrides)) {
    loginMap.set(k, {
      login: k,
      loginKey: k,
      nomeVendedor: ov.nomeVendedor,
      coordenador: ov.coordenador ?? loginMap.get(k)?.coordenador ?? '',
      equipe: loginMap.get(k)?.equipe ?? 'Manual',
      sourceSheet: 'Correção manual',
      sourceRow: 0,
    });
  }

  // 2. Build Portfolio Reference Map keyed strictly by CD_IMOVEL / COD_IMOVEL
  const portfolioMap = new Map<string, MduPortfolioEntry>();
  const allCondoKeysSeen = new Set<string>();
  const allImoveisKeysSeen = new Set<string>();

  const refSheetsPool = referencePortfolioBatch
    ? referencePortfolioBatch.rawSheets
    : rawSheets;

  const portfolioSourceLabel = referencePortfolioBatch
    ? `${referencePortfolioBatch.periodLabel} (${referencePortfolioBatch.fileName})`
    : `Aba CarteiraExecutivos_Premium (${batch.fileName})`;

  const carteiraSheetName = findSheetKey(refSheetsPool, 'CarteiraExecutivos_Premium');
  const totalCondSheetName = findSheetKey(rawSheets, 'Total_Condomínio_Venda');

  const portfolioSheetsToRead: Array<{ name: string; pool: typeof rawSheets; isPrimary: boolean }> = [];
  if (carteiraSheetName) {
    portfolioSheetsToRead.push({ name: carteiraSheetName, pool: refSheetsPool, isPrimary: true });
  } else if (referencePortfolioBatch) {
    // Allow using any primary sheets from a separate reference batch (e.g. novembro.xlsx)
    for (const sName of Object.keys(referencePortfolioBatch.rawSheets)) {
      portfolioSheetsToRead.push({ name: sName, pool: referencePortfolioBatch.rawSheets, isPrimary: true });
    }
  }
  if (totalCondSheetName) {
    portfolioSheetsToRead.push({ name: totalCondSheetName, pool: rawSheets, isPrimary: false });
  }

  for (const { name: sName, pool, isPrimary } of portfolioSheetsToRead) {
    const sheet = pool[sName];
    if (!sheet || sheet.rows.length === 0) continue;

    const codeCol = findHeader(
      sheet.headers,
      ['CD_IMOVEL', 'COD_IMOVEL', 'CODIGO_IMOVEL', 'ID_IMOVEL', 'CD_UNIDADE', 'COD_UNIDADE'],
      ['CD_IMOVEL', 'COD_IMOVEL']
    );
    if (!codeCol) continue;

    const execCol = findHeader(
      sheet.headers,
      ['EXECUTIVO', 'EXECUTIVO_RESPONSAVEL', 'NOME_EXECUTIVO', 'NM_EXECUTIVO', 'RESPONSAVEL', 'CONSULTOR'],
      ['EXECUTIVO', 'RESPONSAVEL']
    );
    const coordCol = findHeader(
      sheet.headers,
      ['COORDENADOR', 'NM_COORDENADOR', 'NOME_COORDENADOR', 'COORD', 'GERENTE'],
      ['COORDENADOR']
    );
    const addrCol = findHeader(
      sheet.headers,
      ['ENDERECO', 'ENDERECO_COMPLETO', 'LOGRADOURO', 'END_COMPLETO'],
      ['ENDERECO', 'LOGRADOURO']
    );
    const condoCol = findHeader(
      sheet.headers,
      ['CONDOMINIO', 'NM_CONDOMINIO', 'NOME_CONDOMINIO', 'PREDIO', 'EDIFICIO', 'DS_EDIFICIO'],
      ['CONDOMINIO', 'EDIFICIO']
    );
    const cepCol = findHeader(sheet.headers, ['NR_CEP', 'CEP', 'CD_CEP'], ['CEP']);
    const cityCol = findHeader(sheet.headers, ['CIDADE', 'NM_CIDADE', 'MUNICIPIO', 'LOCALIDADE'], ['CIDADE', 'MUNICIPIO']);

    for (const row of sheet.rows) {
      const codeRaw = cellStr(row.values, codeCol);
      const codeKey = normalizeCodeKey(codeRaw);
      if (!codeKey) continue;

      allImoveisKeysSeen.add(codeKey);
      allCondoKeysSeen.add(codeKey);

      const execRaw = cellStr(row.values, execCol);
      const coordRaw = cellStr(row.values, coordCol);
      const isVacant = !execRaw || isUnassignedExecutive(execRaw);

      if (!portfolioMap.has(codeKey)) {
        if (isPrimary || execRaw) {
          portfolioMap.set(codeKey, {
            cdImovel: codeRaw,
            cdImovelKey: codeKey,
            condominioNome: cellStr(row.values, condoCol) || cellStr(row.values, addrCol),
            endereco: cellStr(row.values, addrCol),
            nrCep: cellStr(row.values, cepCol),
            cidade: cellStr(row.values, cityCol),
            executivoResponsavel: isVacant ? '' : execRaw,
            coordenador: coordRaw,
            isVacant,
            hasConflict: false,
            sourceSheet: sName,
            sourceRow: row.rowNumber,
            rawValues: row.values,
          });
        }
      } else if (isPrimary) {
        const existing = portfolioMap.get(codeKey)!;
        const existExecNorm = normalizeExecComparable(existing.executivoResponsavel);
        const newExecNorm = normalizeExecComparable(execRaw);
        if (existExecNorm && newExecNorm && existExecNorm !== newExecNorm) {
          existing.hasConflict = true;
          existing.conflictReason = `Múltiplos responsáveis na carteira (${existing.executivoResponsavel} vs ${execRaw})`;
        }
      }
    }
  }

  // 3. Extract ALL Sales & Installation rows from Base_Geral_ND_MDU and Base_Geral_ND_VendaEquipePremiu
  const salesSheetCandidates: Array<{ sheetName: string; isPremiumSource: boolean }> = [];
  const baseMduKey = findSheetKey(rawSheets, 'Base_Geral_ND_MDU');
  const basePremiumKey = findSheetKey(rawSheets, 'Base_Geral_ND_VendaEquipePremiu');

  if (baseMduKey) salesSheetCandidates.push({ sheetName: baseMduKey, isPremiumSource: false });
  if (basePremiumKey && basePremiumKey !== baseMduKey) {
    salesSheetCandidates.push({ sheetName: basePremiumKey, isPremiumSource: true });
  }

  // Fallback: if neither exact MDU sales sheet is named that way, check any sheet with NR_CONTRATO or CD_LOGIN_VENDEDOR
  if (salesSheetCandidates.length === 0) {
    for (const [sName, payload] of Object.entries(rawSheets)) {
      const hasContract = Boolean(findHeader(payload.headers, ['NR_CONTRATO', 'CONTRATO']));
      const hasLogin = Boolean(findHeader(payload.headers, ['CD_LOGIN_VENDEDOR', 'LOGIN_VENDEDOR', 'LOGIN']));
      if (hasContract || hasLogin) {
        salesSheetCandidates.push({
          sheetName: sName,
          isPremiumSource: normSheet(sName).includes('PREMIU'),
        });
      }
    }
  }

  const sales: MduSaleRecord[] = [];
  const exactSignatureCounts = new Map<string, number>();
  const contractProductsMap = new Map<string, Set<string>>();

  for (const { sheetName: sName, isPremiumSource } of salesSheetCandidates) {
    const sheet = rawSheets[sName];
    if (!sheet || sheet.rows.length === 0) continue;

    const cdImovelCol = findHeader(
      sheet.headers,
      ['CD_IMOVEL', 'COD_IMOVEL', 'CODIGO_IMOVEL', 'ID_IMOVEL'],
      ['CD_IMOVEL', 'COD_IMOVEL']
    );
    const enderecoCol = findHeader(
      sheet.headers,
      ['ENDERECO', 'ENDERECO_COMPLETO', 'LOGRADOURO', 'END_COMPLETO'],
      ['ENDERECO', 'LOGRADOURO']
    );
    const condoCol = findHeader(
      sheet.headers,
      ['NM_CONDOMINIO', 'CONDOMINIO', 'NOME_CONDOMINIO', 'EDIFICIO', 'PREDIO'],
      ['CONDOMINIO', 'EDIFICIO']
    );
    const cepCol = findHeader(sheet.headers, ['NR_CEP', 'CEP', 'CD_CEP'], ['CEP']);
    const cityCol = findHeader(
      sheet.headers,
      ['CIDADE', 'NM_CIDADE', 'MUNICIPIO', 'LOCALIDADE'],
      ['CIDADE', 'MUNICIPIO']
    );
    const loginCol = findHeader(
      sheet.headers,
      ['CD_LOGIN_VENDEDOR', 'LOGIN_VENDEDOR', 'CD_LOGIN', 'LOGIN', 'MATRICULA_VENDEDOR'],
      ['LOGIN_VENDEDOR', 'CD_LOGIN', 'LOGIN']
    );
    const vendedorNomeCol = findHeader(
      sheet.headers,
      ['NM_VENDEDOR', 'NOME_VENDEDOR', 'VENDEDOR', 'NOME_CONSULTOR'],
      ['NOME_VENDEDOR', 'NM_VENDEDOR']
    );
    const execRowCol = findHeader(
      sheet.headers,
      ['EXECUTIVO', 'EXECUTIVO_RESPONSAVEL', 'NOME_EXECUTIVO', 'NM_EXECUTIVO', 'RESPONSAVEL'],
      ['EXECUTIVO', 'RESPONSAVEL']
    );
    const coordRowCol = findHeader(
      sheet.headers,
      ['COORDENADOR', 'NM_COORDENADOR', 'NOME_COORDENADOR', 'COORD'],
      ['COORDENADOR']
    );
    const contratoCol = findHeader(
      sheet.headers,
      ['NR_CONTRATO', 'CONTRATO', 'NUM_CONTRATO', 'NUMERO_CONTRATO'],
      ['CONTRATO']
    );
    const dtVendaCol = findHeader(
      sheet.headers,
      ['DT_VENDA', 'DATA_VENDA', 'DT_EVENTO', 'DATA', 'DT_CONTRATO'],
      ['DT_VENDA', 'DATA_VENDA', 'DT_']
    );
    const indicadorCol = findHeader(
      sheet.headers,
      ['NM_INDICADOR_NEGOCIO', 'INDICADOR_NEGOCIO', 'INDICADOR', 'TIPO_EVENTO', 'EVENTO'],
      ['INDICADOR_NEGOCIO', 'INDICADOR']
    );
    const produtoCol = findHeader(
      sheet.headers,
      ['PRODUTO_ATUAL', 'PRODUTO', 'NM_PRODUTO', 'DS_PRODUTO', 'SERVICO'],
      ['PRODUTO_ATUAL', 'PRODUTO']
    );
    const canalGrupoCol = findHeader(
      sheet.headers,
      ['NM_CANAL_VENDA_GRUPO', 'CANAL_VENDA_GRUPO', 'CANAL_GRUPO', 'GRUPO_CANAL', 'CANAL'],
      ['CANAL_VENDA_GRUPO', 'CANAL_GRUPO']
    );
    const canalSubgrupoCol = findHeader(
      sheet.headers,
      ['NM_CANAL_VENDA_SUBGRUPO', 'CANAL_VENDA_SUBGRUPO', 'CANAL_SUBGRUPO', 'SUBCANAL', 'SUBGRUPO_CANAL'],
      ['CANAL_VENDA_SUBGRUPO', 'SUBGRUPO']
    );
    const qtCol = findHeader(sheet.headers, ['QT', 'QTD', 'QTDE', 'QUANTIDADE', 'VOL'], ['QTD', 'QUANT']);

    for (const row of sheet.rows) {
      const cdImovelRaw = cellStr(row.values, cdImovelCol);
      const cdImovelKey = normalizeCodeKey(cdImovelRaw);
      if (cdImovelKey) {
        allImoveisKeysSeen.add(cdImovelKey);
        allCondoKeysSeen.add(cdImovelKey);
      }

      const portfolioRef = cdImovelKey ? portfolioMap.get(cdImovelKey) ?? null : null;
      const loginRaw = cellStr(row.values, loginCol);
      const loginKey = normalizeLoginKey(loginRaw);

      // Trusted exact login lookup — NEVER fuzzy matched!
      const trustedLogin = loginKey ? loginMap.get(loginKey) : undefined;
      const rowDirectSellerName = cellStr(row.values, vendedorNomeCol);
      const vendedorIdentificado = trustedLogin?.nomeVendedor || rowDirectSellerName || '';
      const loginSourceSheet = trustedLogin
        ? trustedLogin.sourceSheet
        : rowDirectSellerName
        ? sName
        : undefined;

      const execRowRaw = cellStr(row.values, execRowCol);
      const executivoResponsavel = portfolioRef
        ? portfolioRef.executivoResponsavel
        : execRowRaw && !isUnassignedExecutive(execRowRaw)
        ? execRowRaw
        : '';

      const coordenador =
        portfolioRef?.coordenador ||
        trustedLogin?.coordenador ||
        cellStr(row.values, coordRowCol) ||
        '';

      const dateInfo = parseExcelOrTextDate(dtVendaCol ? row.values[dtVendaCol] : null);
      const indicadorRaw = cellStr(row.values, indicadorCol);
      const eventType = classifyEventType(indicadorRaw);
      const produtoAtual = cellStr(row.values, produtoCol);
      const nrContrato = cellStr(row.values, contratoCol);
      const canalGrupo = cellStr(row.values, canalGrupoCol);
      const canalSubgrupo = cellStr(row.values, canalSubgrupoCol);

      const qtParsed = qtCol ? parseNumericValue(row.values[qtCol]) : null;
      const qt = qtParsed !== null ? qtParsed : 1;

      const isPremiumChannel =
        isPremiumSource ||
        normSheet(canalGrupo).includes('PREMIU') ||
        normSheet(canalSubgrupo).includes('PREMIU');

      const endereco = cellStr(row.values, enderecoCol) || portfolioRef?.endereco || '';
      const condominioNome = cellStr(row.values, condoCol) || portfolioRef?.condominioNome || endereco;
      const nrCep = cellStr(row.values, cepCol) || portfolioRef?.nrCep || '';
      const cidade = cellStr(row.values, cityCol) || portfolioRef?.cidade || '';

      // Duplicate & multi-product tracking
      const sig = `${cdImovelKey}|${nrContrato}|${indicadorRaw}|${produtoAtual}|${dateInfo.iso}`;
      exactSignatureCounts.set(sig, (exactSignatureCounts.get(sig) ?? 0) + 1);
      if (nrContrato) {
        const set = contractProductsMap.get(nrContrato) ?? new Set<string>();
        set.add(produtoAtual || '(sem produto)');
        contractProductsMap.set(nrContrato, set);
      }

      // Confrontation Classification (strict, neutral, evidence-based)
      const respNorm = normalizeExecComparable(executivoResponsavel);
      const vendNorm = normalizeExecComparable(vendedorIdentificado);

      let status: MduConfrontationStatus;
      let statusNote: string;

      if (!cdImovelKey) {
        status = 'DIVERGÊNCIA CADASTRAL';
        statusNote = 'CD_IMOVEL ausente na linha de venda. Não foi possível validar o condomínio na carteira.';
      } else if (portfolioRef?.hasConflict) {
        status = 'DIVERGÊNCIA CADASTRAL';
        statusNote = portfolioRef.conflictReason || 'Conflito de responsáveis na base de carteiras.';
      } else if (portfolioRef && portfolioRef.isVacant) {
        status = 'CONDOMÍNIO VAGO';
        statusNote = 'Condomínio consta sem executivo responsável na base de referência.';
      } else if (!portfolioRef && !respNorm) {
        status = 'NECESSITA AUDITORIA';
        statusNote = 'CD_IMOVEL não localizado na base de referência de carteiras.';
      } else if (!vendedorIdentificado) {
        status = 'LOGIN NÃO IDENTIFICADO';
        statusNote = loginRaw
          ? `Login "${loginRaw}" não encontrado na tabela confiável de correspondência (AUX / EQUIPE ABC).`
          : 'CD_LOGIN_VENDEDOR ausente neste registro.';
      } else if (respNorm && vendNorm && respNorm === vendNorm) {
        status = 'VENDA REGULAR';
        statusNote = 'Vendedor identificado coincide com o executivo responsável pelo condomínio.';
      } else if (respNorm && vendNorm && respNorm !== vendNorm) {
        status = 'VENDA FORA DA CARTEIRA';
        statusNote = `Registro de venda atribuído a "${vendedorIdentificado}" em condomínio cadastrado sob "${executivoResponsavel}". Não comprova irregularidade — requer conferência gerencial.`;
      } else {
        status = 'NECESSITA AUDITORIA';
        statusNote = 'Vínculo entre responsável e vendedor incompleto para confirmação automática.';
      }

      const isConflict = status !== 'VENDA REGULAR';

      sales.push({
        id: `mdu::${sName}::${row.rowNumber}`,
        sourceSheet: sName,
        sourceRow: row.rowNumber,
        isPremiumSource,
        isPremiumChannel,
        cdImovel: cdImovelRaw,
        cdImovelKey,
        condominioNome,
        endereco,
        nrCep,
        cidade,
        executivoResponsavel,
        coordenador,
        coordenadorCarteira: portfolioRef?.coordenador || '',
        cdLoginVendedor: loginRaw,
        loginKey,
        vendedorIdentificado,
        loginSourceSheet,
        nrContrato,
        dtVendaRaw: dateInfo.rawStr,
        dtVendaIso: dateInfo.iso,
        dtVendaDisplay: dateInfo.display,
        nmIndicadorNegocio: indicadorRaw,
        eventType,
        produtoAtual,
        nmCanalVendaGrupo: canalGrupo,
        nmCanalVendaSubgrupo: canalSubgrupo,
        qt,
        qtIsExplicit: qtParsed !== null,
        isDuplicateExact: false,
        contractMultiProductCount: 1,
        status,
        statusNote,
        isConflict,
        portfolioRef,
        rawValues: row.values,
      });
    }
  }

  // Flag duplicates & multi-product contracts without deleting anything
  let duplicidadesExatas = 0;
  let contratosMultiProdutos = 0;
  for (const s of sales) {
    const sig = `${s.cdImovelKey}|${s.nrContrato}|${s.nmIndicadorNegocio}|${s.produtoAtual}|${s.dtVendaIso}`;
    if ((exactSignatureCounts.get(sig) ?? 1) > 1) {
      s.isDuplicateExact = true;
      duplicidadesExatas++;
    }
    if (s.nrContrato) {
      const pCount = contractProductsMap.get(s.nrContrato)?.size ?? 1;
      s.contractMultiProductCount = pCount;
      if (pCount > 1) contratosMultiProdutos++;
    }
  }

  // 4. Aggregations & Condo History
  const contractsSet = new Set<string>();
  const sellersSet = new Set<string>();
  const coordsSet = new Set<string>();
  const condosWithSales = new Set<string>();
  const conflictImoveis = new Set<string>();
  const conflictExecs = new Set<string>();
  const statusCounts: Record<MduConfrontationStatus, number> = {
    'VENDA REGULAR': 0,
    'VENDA FORA DA CARTEIRA': 0,
    'CONDOMÍNIO VAGO': 0,
    'LOGIN NÃO IDENTIFICADO': 0,
    'DIVERGÊNCIA CADASTRAL': 0,
    'NECESSITA AUDITORIA': 0,
  };

  let vendasBrutas = 0;
  let instalacoes = 0;
  let vendasPremium = 0;
  let vendasOutrosCanais = 0;

  const coordAgg = new Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>();
  const execAgg = new Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>();
  const cityAgg = new Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>();
  const channelAgg = new Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>();
  const condoAgg = new Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>();
  const dailyMap = new Map<string, { vendasBrutas: number; instalacoes: number }>();
  const condoSalesMap = new Map<string, MduSaleRecord[]>();

  const bump = (
    map: Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>,
    key: string,
    s: MduSaleRecord
  ) => {
    const label = key || 'Não informado';
    if (!map.has(label)) {
      map.set(label, { vb: 0, inst: 0, out: 0, cont: new Set(), cond: new Set(), reg: 0, prem: 0, conf: 0 });
    }
    const b = map.get(label)!;
    b.reg++;
    if (s.eventType === 'VENDA_BRUTA') b.vb += s.qt;
    else if (s.eventType === 'INSTALACAO') b.inst += s.qt;
    else b.out += s.qt;
    if (s.nrContrato) b.cont.add(s.nrContrato);
    if (s.cdImovelKey) b.cond.add(s.cdImovelKey);
    if (s.isPremiumChannel && s.eventType === 'VENDA_BRUTA') b.prem += s.qt;
    if (s.isConflict) b.conf++;
  };

  for (const s of sales) {
    statusCounts[s.status]++;
    if (s.nrContrato) contractsSet.add(s.nrContrato);
    if (s.vendedorIdentificado) sellersSet.add(s.vendedorIdentificado);
    else if (s.cdLoginVendedor) sellersSet.add(s.cdLoginVendedor);
    if (s.coordenador) coordsSet.add(s.coordenador);

    if (s.eventType === 'VENDA_BRUTA') {
      vendasBrutas += s.qt;
      if (s.cdImovelKey) condosWithSales.add(s.cdImovelKey);
      if (s.isPremiumChannel) vendasPremium += s.qt;
      else vendasOutrosCanais += s.qt;
    } else if (s.eventType === 'INSTALACAO') {
      instalacoes += s.qt;
    } else {
      // Other events do NOT count as Venda Bruta or Instalação
      if (s.isPremiumChannel) vendasPremium += 0;
    }

    if (s.isConflict) {
      if (s.cdImovelKey) conflictImoveis.add(s.cdImovelKey);
      if (s.executivoResponsavel) conflictExecs.add(s.executivoResponsavel);
      if (s.vendedorIdentificado) conflictExecs.add(s.vendedorIdentificado);
    }

    bump(coordAgg, s.coordenador || 'Sem coordenador', s);
    bump(execAgg, s.vendedorIdentificado || s.cdLoginVendedor || 'Login não identificado', s);
    bump(cityAgg, s.cidade || 'Não informado', s);
    bump(channelAgg, s.nmCanalVendaGrupo || (s.isPremiumSource ? 'Premium' : 'Não informado'), s);
    bump(
      condoAgg,
      s.cdImovel ? `${s.cdImovel} — ${(s.condominioNome || s.endereco || '').slice(0, 32)}` : 'Sem CD_IMOVEL',
      s
    );

    if (s.dtVendaIso) {
      const dm = dailyMap.get(s.dtVendaIso) ?? { vendasBrutas: 0, instalacoes: 0 };
      if (s.eventType === 'VENDA_BRUTA') dm.vendasBrutas += s.qt;
      else if (s.eventType === 'INSTALACAO') dm.instalacoes += s.qt;
      dailyMap.set(s.dtVendaIso, dm);
    }

    if (s.cdImovelKey) {
      const arr = condoSalesMap.get(s.cdImovelKey) ?? [];
      arr.push(s);
      condoSalesMap.set(s.cdImovelKey, arr);
    }
  }

  const toAggList = (
    map: Map<string, { vb: number; inst: number; out: number; cont: Set<string>; cond: Set<string>; reg: number; prem: number; conf: number }>,
    denomByName?: Map<string, number>
  ): MduAggregatedItem[] =>
    Array.from(map.entries())
      .map(([name, b]) => {
        const denom = denomByName?.get(name) ?? null;
        return {
          name,
          vendasBrutas: b.vb,
          instalacoes: b.inst,
          outros: b.out,
          contratosUnicos: b.cont.size,
          condominiosUnicos: b.cond.size,
          registros: b.reg,
          vendasPremium: b.prem,
          conflitos: b.conf,
          conversaoPct: denom && denom > 0 ? (b.cond.size / denom) * 100 : null,
        };
      })
      .sort((a, b) => b.vendasBrutas - a.vendasBrutas || b.registros - a.registros);

  // Build reliable denominators per coordinator & executive strictly from portfolioMap
  const coordDenom = new Map<string, number>();
  const execDenom = new Map<string, number>();
  for (const p of portfolioMap.values()) {
    const c = p.coordenador || 'Sem coordenador';
    coordDenom.set(c, (coordDenom.get(c) ?? 0) + 1);
    const e = p.executivoResponsavel || 'Sem responsável';
    execDenom.set(e, (execDenom.get(e) ?? 0) + 1);
    if (p.coordenador) coordsSet.add(p.coordenador);
  }

  // Build Condo History Dictionary across portfolio + sales
  const condoKeysAll = new Set<string>([...portfolioMap.keys(), ...condoSalesMap.keys()]);
  const condoMap: Record<string, MduCondoHistory> = {};
  const condoList: MduCondoHistory[] = [];

  for (const k of condoKeysAll) {
    const pRef = portfolioMap.get(k) ?? null;
    const cSales = condoSalesMap.get(k) ?? [];
    const firstSale = cSales[0];

    const contratos = Array.from(new Set(cSales.map((s) => s.nrContrato).filter(Boolean)));
    const vendedores = Array.from(new Set(cSales.map((s) => s.vendedorIdentificado).filter(Boolean)));
    const logins = Array.from(new Set(cSales.map((s) => s.cdLoginVendedor).filter(Boolean)));
    const datas = Array.from(new Set(cSales.map((s) => s.dtVendaDisplay).filter(Boolean)));
    const produtos = Array.from(new Set(cSales.map((s) => s.produtoAtual).filter(Boolean)));
    const canais = Array.from(new Set(cSales.map((s) => s.nmCanalVendaGrupo).filter(Boolean)));
    const divergencias = cSales.filter((s) => s.isConflict);

    let vb = 0;
    let inst = 0;
    for (const s of cSales) {
      if (s.eventType === 'VENDA_BRUTA') vb += s.qt;
      else if (s.eventType === 'INSTALACAO') inst += s.qt;
    }

    const hist: MduCondoHistory = {
      cdImovel: pRef?.cdImovel || firstSale?.cdImovel || k,
      cdImovelKey: k,
      condominioNome: pRef?.condominioNome || firstSale?.condominioNome || '',
      enderecoCompleto: pRef?.endereco || firstSale?.endereco || '',
      nrCep: pRef?.nrCep || firstSale?.nrCep || '',
      cidade: pRef?.cidade || firstSale?.cidade || '',
      responsavelCadastrado: pRef?.executivoResponsavel || '',
      coordenador: pRef?.coordenador || firstSale?.coordenador || '',
      isVacant: pRef ? pRef.isVacant : true,
      portfolioRef: pRef,
      sales: cSales,
      contratosUnicos: contratos,
      vendedoresIdentificados: vendedores,
      loginsUtilizados: logins,
      datasVendas: datas,
      produtos,
      canais,
      vendasBrutas: vb,
      instalacoes: inst,
      divergencias,
    };
    condoMap[k] = hist;
    condoList.push(hist);
  }

  condoList.sort((a, b) => b.vendasBrutas - a.vendasBrutas || b.sales.length - a.sales.length);

  const totalCondominios = Math.max(allCondoKeysSeen.size, portfolioMap.size);
  const condominiosComVendasCount = condosWithSales.size;
  const condominiosSemVendasCount = Math.max(0, totalCondominios - condominiosComVendasCount);

  const conflicts = sales.filter((s) => s.isConflict);

  const dailyEvolution = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => {
      const [y, m, d] = date.split('-');
      return {
        date,
        label: `${d}/${m}/${y.slice(2)}`,
        vendasBrutas: val.vendasBrutas,
        instalacoes: val.instalacoes,
      };
    });

  const unmatchedSheetCount = sheetStatuses.filter((s) => !s.found).length;

  const calculationRules = [
    'Venda Bruta e Instalação são contabilizadas separadamente a partir de NM_INDICADOR_NEGOCIO (nunca somadas como duas vendas independentes).',
    'Total de contratos utiliza contagem única de NR_CONTRATO (verificando duplicidades e múltiplos produtos sem excluir registros).',
    'CD_IMOVEL é o identificador prioritário do condomínio (nunca confundido com endereço físico).',
    'Associação de CD_LOGIN_VENDEDOR ao nome do vendedor usa somente correspondência exata na tabela confiável (AUX / EQUIPE ABC / CarteiraExecutivos_Premium) ou correção manual explícita — sem aproximação de nomes.',
    'Venda realizada por profissional diferente do responsável é sinalizada como "VENDA FORA DA CARTEIRA" para conferência gerencial, sem acusação automática de irregularidade.',
    'Conversão (%) só é exibida quando há denominador confiável de condomínios na base de carteira: (Condomínios com venda ÷ Condomínios da carteira) × 100.',
  ];

  return {
    batchId: batch.id,
    fileName: batch.fileName,
    periodLabel: batch.periodLabel,
    portfolioSourceLabel,
    sheetStatuses,
    otherSheetsSummary,
    loginLookup: Array.from(loginMap.values()).sort((a, b) => a.login.localeCompare(b.login)),
    sales,
    conflicts,
    condoList,
    condoMap,
    kpis: {
      totalImoveis: allImoveisKeysSeen.size,
      totalCondominios,
      totalContratos: contractsSet.size,
      vendasBrutas,
      instalacoes,
      executivosVendedores: sellersSet.size,
      coordenadores: coordsSet.size,
      condominiosComVendas: condominiosComVendasCount,
      condominiosSemVendas: condominiosSemVendasCount,
      vendasPremium,
      vendasOutrosCanais,
      divergenciasAtribuicao: conflicts.length,
      vendasForaCarteira: statusCounts['VENDA FORA DA CARTEIRA'],
      imoveisEmConflito: conflictImoveis.size,
      executivosEnvolvidosConflito: conflictExecs.size,
      loginsNaoIdentificados: statusCounts['LOGIN NÃO IDENTIFICADO'],
      imoveisVagosConflito: statusCounts['CONDOMÍNIO VAGO'],
      ocorrenciasPendentes:
        statusCounts['VENDA FORA DA CARTEIRA'] +
        statusCounts['LOGIN NÃO IDENTIFICADO'] +
        statusCounts['DIVERGÊNCIA CADASTRAL'] +
        statusCounts['NECESSITA AUDITORIA'] +
        statusCounts['CONDOMÍNIO VAGO'],
      statusCounts,
      duplicidadesExatas,
      contratosMultiProdutos,
    },
    byCoordinator: toAggList(coordAgg, coordDenom),
    byExecutive: toAggList(execAgg, execDenom),
    byCity: toAggList(cityAgg),
    byChannel: toAggList(channelAgg),
    byCondo: toAggList(condoAgg),
    dailyEvolution,
    unmatchedSheetCount,
    calculationRules,
  };
}
