import { ImportBatch, NormalizedRecord } from '../types/territory';
import { getEffectiveMapping, isUnassignedExecutive } from '../utils/columnMatcher';
import { normalizeText } from '../utils/formatters';

export type AddressMovementClassification =
  | 'MANTIDO'
  | 'TRANSFERIDO'
  | 'NOVO REGISTRO'
  | 'REMOVIDO'
  | 'ATRIBUÍDO'
  | 'DESOCUPADO'
  | 'DIVERGENTE';

export const MOVEMENT_CLASSIFICATIONS: AddressMovementClassification[] = [
  'MANTIDO',
  'TRANSFERIDO',
  'NOVO REGISTRO',
  'REMOVIDO',
  'ATRIBUÍDO',
  'DESOCUPADO',
  'DIVERGENTE',
];

export interface KeyEquivalenceReport {
  baseBatchId: string;
  basePeriodLabel: string;
  baseFileName: string;
  baseKeyColumns: string[];
  baseTotalRows: number;
  baseWithKey: number;
  baseMissingKey: number;
  baseDuplicateRows: number;
  targetBatchId: string;
  targetPeriodLabel: string;
  targetFileName: string;
  targetKeyColumns: string[];
  targetTotalRows: number;
  targetWithKey: number;
  targetMissingKey: number;
  targetDuplicateRows: number;
  isEquivalent: boolean;
  equivalenceNote: string;
  matchedUniqueKeys: number;
}

export interface AddressMovementRow {
  id: string;
  codigoKey: string;
  codigoImovel: string;
  classification: AddressMovementClassification;
  hasDivergenceFlag: boolean;
  addressChangedSameId: boolean;
  carteiraChanged: boolean;
  divergenceReasons: string[];

  enderecoCompleto: string;
  enderecoAnterior: string;
  enderecoAtual: string;
  cidade: string;
  cep: string;

  executivoAnterior: string;
  carteiraAnterior: string;
  coordenadorAnterior: string;

  executivoAtual: string;
  carteiraAtual: string;
  coordenadorAtual: string;

  periodoAnterior: string;
  periodoAtual: string;

  baseRecord: NormalizedRecord | null;
  targetRecord: NormalizedRecord | null;
}

export interface TransferPairDetail {
  fromExecutive: string;
  toExecutive: string;
  count: number;
  records: AddressMovementRow[];
}

export interface TransferMatrixResult {
  origins: string[]; // Rows (executives who transferred properties out)
  destinations: string[]; // Columns (executives who received properties)
  cells: Record<string, Record<string, AddressMovementRow[]>>;
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
  pairs: TransferPairDetail[];
}

export interface ExecutiveFlowCounter {
  executive: string;
  count: number;
  records: AddressMovementRow[];
}

export interface ExecutiveMovementTracking {
  executive: string;
  recebidosTotal: number; // transferidos de outros + atribuidos + novos
  recebidosDeTransferencia: number;
  recebidosAtribuidos: number;
  recebidosNovos: number;
  entreguesTotal: number; // transferidos para outros + desocupados + removidos
  entreguesPorTransferencia: number;
  entreguesDesocupados: number;
  entreguesRemovidos: number;
  mantidos: number;
  divergentes: number;
  recebidosRecords: AddressMovementRow[];
  entreguesRecords: AddressMovementRow[];
  mantidosRecords: AddressMovementRow[];
  origens: ExecutiveFlowCounter[]; // De quais executivos recebeu
  destinos: ExecutiveFlowCounter[]; // Para quais executivos transferiu
}

export interface MovementCenterStats {
  totalRegistrosMov: number;
  mantidos: number;
  transferidos: number;
  novosRegistros: number;
  removidos: number;
  atribuidos: number;
  desocupados: number;
  divergentes: number;
  totalRecebidos: number; // transferidos + atribuidos + novos
  totalTransferidosOutros: number; // transferidos entre executivos distintos
  comMudancaEnderecoMesmoCodigo: number;
  comMudancaCarteira: number;
}

export interface MovementCenterResult {
  equivalence: KeyEquivalenceReport;
  rows: AddressMovementRow[];
  stats: MovementCenterStats;
  matrix: TransferMatrixResult;
  executivesList: string[];
  trackingByExecutive: Record<string, ExecutiveMovementTracking>;
}

const UNASSIGNED_LABEL = 'Sem responsável';

function normalizeExecName(name: string): string {
  if (!name || isUnassignedExecutive(name)) return '';
  return normalizeText(name);
}

function getKeyColumnsForBatch(batch: ImportBatch): string[] {
  const cols = new Set<string>();
  for (const sh of batch.sheets) {
    if (
      batch.activeSheetFilter &&
      batch.activeSheetFilter !== '__ALL__' &&
      batch.activeSheetFilter !== sh.sheetName
    ) {
      continue;
    }
    const eff = getEffectiveMapping(sh.autoMapping, sh.manualMapping);
    if (eff.codigoImovel) {
      cols.add(eff.codigoImovel);
    }
  }
  return Array.from(cols);
}

function cleanDisplayExec(raw: string): string {
  if (!raw || isUnassignedExecutive(raw)) return UNASSIGNED_LABEL;
  return raw.trim();
}

export function buildMovementCenter(
  baseBatch: ImportBatch,
  baseRecords: NormalizedRecord[],
  targetBatch: ImportBatch,
  targetRecords: NormalizedRecord[]
): MovementCenterResult {
  const baseKeyColumns = getKeyColumnsForBatch(baseBatch);
  const targetKeyColumns = getKeyColumnsForBatch(targetBatch);

  const baseByKey = new Map<string, NormalizedRecord[]>();
  const targetByKey = new Map<string, NormalizedRecord[]>();
  const baseMissingRecords: NormalizedRecord[] = [];
  const targetMissingRecords: NormalizedRecord[] = [];

  for (const r of baseRecords) {
    if (!r.codigoKey) {
      baseMissingRecords.push(r);
      continue;
    }
    const group = baseByKey.get(r.codigoKey) ?? [];
    group.push(r);
    baseByKey.set(r.codigoKey, group);
  }

  for (const r of targetRecords) {
    if (!r.codigoKey) {
      targetMissingRecords.push(r);
      continue;
    }
    const group = targetByKey.get(r.codigoKey) ?? [];
    group.push(r);
    targetByKey.set(r.codigoKey, group);
  }

  let baseDuplicateRows = 0;
  for (const g of baseByKey.values()) {
    if (g.length > 1) baseDuplicateRows += g.length - 1;
  }
  let targetDuplicateRows = 0;
  for (const g of targetByKey.values()) {
    if (g.length > 1) targetDuplicateRows += g.length - 1;
  }

  const allKeys = new Set<string>([...baseByKey.keys(), ...targetByKey.keys()]);
  let matchedUniqueKeys = 0;
  for (const k of allKeys) {
    if (baseByKey.has(k) && targetByKey.has(k)) matchedUniqueKeys++;
  }

  const isBothValidKey = baseKeyColumns.length > 0 && targetKeyColumns.length > 0;
  const normalizedBaseKeyNames = baseKeyColumns.map((c) => normalizeText(c).replace(/\s+/g, '_'));
  const normalizedTargetKeyNames = targetKeyColumns.map((c) => normalizeText(c).replace(/\s+/g, '_'));
  const exactSameCol = normalizedBaseKeyNames.some((c) => normalizedTargetKeyNames.includes(c));
  const equivalentAlias =
    isBothValidKey &&
    (exactSameCol ||
      (normalizedBaseKeyNames.some((c) => c.includes('IMOV')) &&
        normalizedTargetKeyNames.some((c) => c.includes('IMOV'))));

  const equivalenceNote = !isBothValidKey
    ? 'Uma ou ambas as bases não possuem coluna COD_IMOVEL / CD_IMOVEL mapeada. Use o Mapeamento Manual em Importação de Bases.'
    : exactSameCol
    ? `Chave equivalente confirmada (${baseKeyColumns.join(', ')} ↔ ${targetKeyColumns.join(', ')}). ${matchedUniqueKeys.toLocaleString('pt-BR')} códigos cruzados entre períodos.`
    : equivalentAlias
    ? `Equivalência validada entre identificadores de imóvel (${baseKeyColumns.join(', ')} ↔ ${targetKeyColumns.join(', ')}). ${matchedUniqueKeys.toLocaleString('pt-BR')} códigos cruzados.`
    : `Atenção: colunas de chave distintas (${baseKeyColumns.join(', ')} ↔ ${targetKeyColumns.join(', ')}). Verifique se representam o mesmo identificador de imóvel.`;

  const equivalence: KeyEquivalenceReport = {
    baseBatchId: baseBatch.id,
    basePeriodLabel: baseBatch.periodLabel,
    baseFileName: baseBatch.fileName,
    baseKeyColumns,
    baseTotalRows: baseRecords.length,
    baseWithKey: baseRecords.length - baseMissingRecords.length,
    baseMissingKey: baseMissingRecords.length,
    baseDuplicateRows,
    targetBatchId: targetBatch.id,
    targetPeriodLabel: targetBatch.periodLabel,
    targetFileName: targetBatch.fileName,
    targetKeyColumns,
    targetTotalRows: targetRecords.length,
    targetWithKey: targetRecords.length - targetMissingRecords.length,
    targetMissingKey: targetMissingRecords.length,
    targetDuplicateRows,
    isEquivalent: isBothValidKey && (exactSameCol || equivalentAlias),
    equivalenceNote,
    matchedUniqueKeys,
  };

  const rows: AddressMovementRow[] = [];

  for (const key of allKeys) {
    const baseGroup = baseByKey.get(key) ?? [];
    const targetGroup = targetByKey.get(key) ?? [];
    const baseRec = baseGroup[0] ?? null;
    const targetRec = targetGroup[0] ?? null;

    const divergenceReasons: string[] = [];

    // Check duplicate key conflicts within either base
    if (baseGroup.length > 1) {
      const execSet = new Set(baseGroup.map((r) => normalizeExecName(r.executivo)));
      if (execSet.size > 1) {
        divergenceReasons.push(
          `Duplicidade com executivos conflitantes em ${baseBatch.periodLabel} (${baseGroup.length} linhas)`
        );
      } else {
        divergenceReasons.push(
          `Código duplicado em ${baseBatch.periodLabel} (${baseGroup.length} linhas)`
        );
      }
    }
    if (targetGroup.length > 1) {
      const execSet = new Set(targetGroup.map((r) => normalizeExecName(r.executivo)));
      if (execSet.size > 1) {
        divergenceReasons.push(
          `Duplicidade com executivos conflitantes em ${targetBatch.periodLabel} (${targetGroup.length} linhas)`
        );
      } else {
        divergenceReasons.push(
          `Código duplicado em ${targetBatch.periodLabel} (${targetGroup.length} linhas)`
        );
      }
    }

    const baseExecNorm = baseRec ? normalizeExecName(baseRec.executivo) : '';
    const targetExecNorm = targetRec ? normalizeExecName(targetRec.executivo) : '';
    const baseCartNorm = baseRec ? normalizeText(baseRec.carteira) : '';
    const targetCartNorm = targetRec ? normalizeText(targetRec.carteira) : '';
    const baseAddrNorm = baseRec ? baseRec.canonicalAddress : '';
    const targetAddrNorm = targetRec ? targetRec.canonicalAddress : '';

    const addressChangedSameId = Boolean(
      baseRec && targetRec && baseAddrNorm && targetAddrNorm && baseAddrNorm !== targetAddrNorm
    );
    const carteiraChanged = Boolean(baseRec && targetRec && baseCartNorm !== targetCartNorm);

    if (addressChangedSameId) {
      divergenceReasons.push(
        `Endereço/descrição alterada mantendo mesmo código (${baseRec!.enderecoCompleto} → ${targetRec!.enderecoCompleto})`
      );
    }

    // Strict primary classification according to user rules
    let classification: AddressMovementClassification;

    // Duplicate with conflicting executive assignments is strictly DIVERGENTE
    const hasConflictingDupExec =
      (baseGroup.length > 1 && new Set(baseGroup.map((r) => normalizeExecName(r.executivo))).size > 1) ||
      (targetGroup.length > 1 && new Set(targetGroup.map((r) => normalizeExecName(r.executivo))).size > 1);

    if (hasConflictingDupExec) {
      classification = 'DIVERGENTE';
    } else if (!baseRec && targetRec) {
      // Strictly absent in base, present in target (key exists)
      classification = 'NOVO REGISTRO';
    } else if (baseRec && !targetRec) {
      // Strictly present in base, absent in target
      classification = 'REMOVIDO';
    } else if (baseRec && targetRec) {
      // Matched by priority identifier — NEVER classified as NOVO even if address changed!
      if (!baseExecNorm && targetExecNorm) {
        classification = 'ATRIBUÍDO';
      } else if (baseExecNorm && !targetExecNorm) {
        classification = 'DESOCUPADO';
      } else if (baseExecNorm !== targetExecNorm) {
        classification = 'TRANSFERIDO';
      } else {
        classification = 'MANTIDO';
      }
    } else {
      classification = 'DIVERGENTE';
    }

    const ref = targetRec ?? baseRec!;
    rows.push({
      id: `mov::${baseBatch.id}__${targetBatch.id}::${key}`,
      codigoKey: key,
      codigoImovel: ref.codigoImovel || key,
      classification,
      hasDivergenceFlag: divergenceReasons.length > 0 || classification === 'DIVERGENTE',
      addressChangedSameId,
      carteiraChanged,
      divergenceReasons,
      enderecoCompleto: targetRec?.enderecoCompleto || baseRec?.enderecoCompleto || '',
      enderecoAnterior: baseRec?.enderecoCompleto || '',
      enderecoAtual: targetRec?.enderecoCompleto || '',
      cidade: targetRec?.cidade || baseRec?.cidade || '',
      cep: targetRec?.cep || baseRec?.cep || '',
      executivoAnterior: baseRec ? cleanDisplayExec(baseRec.executivo) : '—',
      carteiraAnterior: baseRec ? baseRec.carteira || '—' : '—',
      coordenadorAnterior: baseRec ? baseRec.coordenador || '—' : '—',
      executivoAtual: targetRec ? cleanDisplayExec(targetRec.executivo) : '—',
      carteiraAtual: targetRec ? targetRec.carteira || '—' : '—',
      coordenadorAtual: targetRec ? targetRec.coordenador || '—' : '—',
      periodoAnterior: baseBatch.periodLabel,
      periodoAtual: targetBatch.periodLabel,
      baseRecord: baseRec,
      targetRecord: targetRec,
    });
  }

  // Append records WITHOUT valid identifier explicitly as DIVERGENTE (never as NOVO or TRANSFERIDO!)
  for (const r of baseMissingRecords) {
    rows.push({
      id: `mov-nokey-base::${r.id}`,
      codigoKey: '',
      codigoImovel: '(sem código)',
      classification: 'DIVERGENTE',
      hasDivergenceFlag: true,
      addressChangedSameId: false,
      carteiraChanged: false,
      divergenceReasons: [
        `Sem COD_IMOVEL / CD_IMOVEL em ${baseBatch.periodLabel} (${r.sheetName} · L${r.rawRowNumber}). Não cruzado para evitar falsas movimentações.`,
      ],
      enderecoCompleto: r.enderecoCompleto,
      enderecoAnterior: r.enderecoCompleto,
      enderecoAtual: '',
      cidade: r.cidade,
      cep: r.cep,
      executivoAnterior: cleanDisplayExec(r.executivo),
      carteiraAnterior: r.carteira || '—',
      coordenadorAnterior: r.coordenador || '—',
      executivoAtual: '—',
      carteiraAtual: '—',
      coordenadorAtual: '—',
      periodoAnterior: baseBatch.periodLabel,
      periodoAtual: targetBatch.periodLabel,
      baseRecord: r,
      targetRecord: null,
    });
  }

  for (const r of targetMissingRecords) {
    rows.push({
      id: `mov-nokey-target::${r.id}`,
      codigoKey: '',
      codigoImovel: '(sem código)',
      classification: 'DIVERGENTE',
      hasDivergenceFlag: true,
      addressChangedSameId: false,
      carteiraChanged: false,
      divergenceReasons: [
        `Sem COD_IMOVEL / CD_IMOVEL em ${targetBatch.periodLabel} (${r.sheetName} · L${r.rawRowNumber}). Não cruzado para evitar falsas movimentações.`,
      ],
      enderecoCompleto: r.enderecoCompleto,
      enderecoAnterior: '',
      enderecoAtual: r.enderecoCompleto,
      cidade: r.cidade,
      cep: r.cep,
      executivoAnterior: '—',
      carteiraAnterior: '—',
      coordenadorAnterior: '—',
      executivoAtual: cleanDisplayExec(r.executivo),
      carteiraAtual: r.carteira || '—',
      coordenadorAtual: r.coordenador || '—',
      periodoAnterior: baseBatch.periodLabel,
      periodoAtual: targetBatch.periodLabel,
      baseRecord: null,
      targetRecord: r,
    });
  }

  // Stats
  let mantidos = 0;
  let transferidos = 0;
  let novosRegistros = 0;
  let removidos = 0;
  let atribuidos = 0;
  let desocupados = 0;
  let divergentes = 0;
  let comMudancaEnderecoMesmoCodigo = 0;
  let comMudancaCarteira = 0;

  for (const row of rows) {
    if (row.classification === 'MANTIDO') mantidos++;
    else if (row.classification === 'TRANSFERIDO') transferidos++;
    else if (row.classification === 'NOVO REGISTRO') novosRegistros++;
    else if (row.classification === 'REMOVIDO') removidos++;
    else if (row.classification === 'ATRIBUÍDO') atribuidos++;
    else if (row.classification === 'DESOCUPADO') desocupados++;
    if (row.classification === 'DIVERGENTE' || row.hasDivergenceFlag) divergentes++;
    if (row.addressChangedSameId) comMudancaEnderecoMesmoCodigo++;
    if (row.carteiraChanged) comMudancaCarteira++;
  }

  // Build Transfer Matrix (only proven TRANSFERIDO between distinct valid executives)
  const cells: Record<string, Record<string, AddressMovementRow[]>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  const originSet = new Set<string>();
  const destSet = new Set<string>();
  let grandTotal = 0;

  for (const row of rows) {
    if (row.classification !== 'TRANSFERIDO') continue;
    const from = row.executivoAnterior;
    const to = row.executivoAtual;
    if (!from || !to || from === '—' || to === '—' || from === to) continue;

    originSet.add(from);
    destSet.add(to);
    if (!cells[from]) cells[from] = {};
    if (!cells[from][to]) cells[from][to] = [];
    cells[from][to].push(row);
    rowTotals[from] = (rowTotals[from] ?? 0) + 1;
    colTotals[to] = (colTotals[to] ?? 0) + 1;
    grandTotal++;
  }

  const origins = Array.from(originSet).sort((a, b) => (rowTotals[b] ?? 0) - (rowTotals[a] ?? 0));
  const destinations = Array.from(destSet).sort((a, b) => (colTotals[b] ?? 0) - (colTotals[a] ?? 0));
  const pairs: TransferPairDetail[] = [];
  for (const from of origins) {
    for (const to of destinations) {
      const list = cells[from]?.[to];
      if (list && list.length > 0) {
        pairs.push({ fromExecutive: from, toExecutive: to, count: list.length, records: list });
      }
    }
  }
  pairs.sort((a, b) => b.count - a.count);

  const matrix: TransferMatrixResult = {
    origins,
    destinations,
    cells,
    rowTotals,
    colTotals,
    grandTotal,
    pairs,
  };

  // Build Executive Movement Tracking
  const execSet = new Set<string>();
  for (const row of rows) {
    if (row.executivoAnterior && row.executivoAnterior !== '—' && row.executivoAnterior !== UNASSIGNED_LABEL) {
      execSet.add(row.executivoAnterior);
    }
    if (row.executivoAtual && row.executivoAtual !== '—' && row.executivoAtual !== UNASSIGNED_LABEL) {
      execSet.add(row.executivoAtual);
    }
  }
  const executivesList = Array.from(execSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const trackingByExecutive: Record<string, ExecutiveMovementTracking> = {};
  for (const exec of executivesList) {
    const recebidosRecords: AddressMovementRow[] = [];
    const entreguesRecords: AddressMovementRow[] = [];
    const mantidosRecords: AddressMovementRow[] = [];
    const origensMap = new Map<string, AddressMovementRow[]>();
    const destinosMap = new Map<string, AddressMovementRow[]>();

    let recebidosDeTransferencia = 0;
    let recebidosAtribuidos = 0;
    let recebidosNovos = 0;
    let entreguesPorTransferencia = 0;
    let entreguesDesocupados = 0;
    let entreguesRemovidos = 0;
    let divergExec = 0;

    for (const row of rows) {
      const isFrom = row.executivoAnterior === exec;
      const isTo = row.executivoAtual === exec;
      if (!isFrom && !isTo) continue;

      if (row.hasDivergenceFlag) divergExec++;

      if (row.classification === 'MANTIDO' && isTo) {
        mantidosRecords.push(row);
      } else if (row.classification === 'TRANSFERIDO') {
        if (isTo && !isFrom) {
          recebidosRecords.push(row);
          recebidosDeTransferencia++;
          const list = origensMap.get(row.executivoAnterior) ?? [];
          list.push(row);
          origensMap.set(row.executivoAnterior, list);
        } else if (isFrom && !isTo) {
          entreguesRecords.push(row);
          entreguesPorTransferencia++;
          const list = destinosMap.get(row.executivoAtual) ?? [];
          list.push(row);
          destinosMap.set(row.executivoAtual, list);
        }
      } else if (row.classification === 'ATRIBUÍDO' && isTo) {
        recebidosRecords.push(row);
        recebidosAtribuidos++;
        const list = origensMap.get(UNASSIGNED_LABEL) ?? [];
        list.push(row);
        origensMap.set(UNASSIGNED_LABEL, list);
      } else if (row.classification === 'DESOCUPADO' && isFrom) {
        entreguesRecords.push(row);
        entreguesDesocupados++;
        const list = destinosMap.get(UNASSIGNED_LABEL) ?? [];
        list.push(row);
        destinosMap.set(UNASSIGNED_LABEL, list);
      } else if (row.classification === 'NOVO REGISTRO' && isTo) {
        recebidosRecords.push(row);
        recebidosNovos++;
      } else if (row.classification === 'REMOVIDO' && isFrom) {
        entreguesRecords.push(row);
        entreguesRemovidos++;
      }
    }

    const origens = Array.from(origensMap.entries())
      .map(([executive, records]) => ({ executive, count: records.length, records }))
      .sort((a, b) => b.count - a.count);
    const destinos = Array.from(destinosMap.entries())
      .map(([executive, records]) => ({ executive, count: records.length, records }))
      .sort((a, b) => b.count - a.count);

    trackingByExecutive[exec] = {
      executive: exec,
      recebidosTotal: recebidosRecords.length,
      recebidosDeTransferencia,
      recebidosAtribuidos,
      recebidosNovos,
      entreguesTotal: entreguesRecords.length,
      entreguesPorTransferencia,
      entreguesDesocupados,
      entreguesRemovidos,
      mantidos: mantidosRecords.length,
      divergentes: divergExec,
      recebidosRecords,
      entreguesRecords,
      mantidosRecords,
      origens,
      destinos,
    };
  }

  return {
    equivalence,
    rows,
    stats: {
      totalRegistrosMov: rows.length,
      mantidos,
      transferidos,
      novosRegistros,
      removidos,
      atribuidos,
      desocupados,
      divergentes,
      totalRecebidos: transferidos + atribuidos + novosRegistros,
      totalTransferidosOutros: transferidos,
      comMudancaEnderecoMesmoCodigo,
      comMudancaCarteira,
    },
    matrix,
    executivesList,
    trackingByExecutive,
  };
}
