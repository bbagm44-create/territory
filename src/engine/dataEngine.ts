import {
  AuditEvent,
  ComparisonItem,
  ComparisonResult,
  DashboardKPIs,
  ExecutiveProfile,
  FieldDiff,
  GeocacheEntry,
  GlobalFilters,
  ImportBatch,
  MovementType,
  NormalizedRecord,
  PortfolioSummary,
  RawRowRecord,
} from '../types/territory';
import {
  getEffectiveMapping,
  isUnassignedExecutive,
  isVacantByStatusOrExec,
  parseCoordinate,
} from '../utils/columnMatcher';
import { normalizeText } from '../utils/formatters';

function getStr(
  row: RawRowRecord['values'],
  header: string | undefined
): string {
  if (!header) return '';
  const val = row[header];
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function buildCanonicalAddress(
  endereco: string,
  numero: string,
  cidade: string,
  uf: string,
  cep: string
): { display: string; canonical: string } {
  const streetPart =
    numero && endereco && !endereco.includes(numero)
      ? `${endereco}, ${numero}`
      : endereco;
  const parts = [streetPart, cidade, uf].filter(Boolean);
  const display = parts.join(' - ') || cep || '';
  const canonical = normalizeText([streetPart, cidade, uf, cep].filter(Boolean).join(' '));
  return { display, canonical };
}

export function normalizeBatchRecords(
  batch: ImportBatch,
  rawBySheet: Record<string, { headers: string[]; rows: RawRowRecord[] }>,
  geocache: Map<string, GeocacheEntry>
): NormalizedRecord[] {
  const records: NormalizedRecord[] = [];
  const keyCounts = new Map<string, number>();

  for (const sheetStats of batch.sheets) {
    if (
      batch.activeSheetFilter &&
      batch.activeSheetFilter !== '__ALL__' &&
      batch.activeSheetFilter !== sheetStats.sheetName
    ) {
      continue;
    }

    const rawSheet = rawBySheet[sheetStats.sheetName];
    if (!rawSheet) continue;

    const mapping = getEffectiveMapping(sheetStats.autoMapping, sheetStats.manualMapping);

    for (const rawRow of rawSheet.rows) {
      const vals = rawRow.values;
      const codigoImovel = getStr(vals, mapping.codigoImovel);
      const codigoKey = codigoImovel ? normalizeText(codigoImovel).replace(/\s+/g, '') : '';
      const endereco = getStr(vals, mapping.endereco);
      const numero = getStr(vals, mapping.numero);
      const complemento = getStr(vals, mapping.complemento);
      const bairro = getStr(vals, mapping.bairro);
      const cidade = getStr(vals, mapping.cidade);
      const uf = getStr(vals, mapping.uf).toUpperCase();
      const cep = getStr(vals, mapping.cep);
      const executivo = getStr(vals, mapping.executivo);
      const coordenador = getStr(vals, mapping.coordenador);
      const carteira = getStr(vals, mapping.carteira);
      const status = getStr(vals, mapping.status);
      const regional = getStr(vals, mapping.regional);
      const tipoImovel = getStr(vals, mapping.tipoImovel);
      const observacoes = getStr(vals, mapping.observacoes);

      const { display: enderecoCompleto, canonical: canonicalAddress } =
        buildCanonicalAddress(endereco, numero, cidade, uf, cep);

      const rawLat = mapping.latitude ? vals[mapping.latitude] : null;
      const rawLng = mapping.longitude ? vals[mapping.longitude] : null;
      const parsedLat = parseCoordinate(rawLat, 'lat');
      const parsedLng = parseCoordinate(rawLng, 'lng');

      let latitude: number | null = null;
      let longitude: number | null = null;
      let coordSource: 'file' | 'nominatim' | 'none' = 'none';
      let coordDisplayName: string | undefined;

      if (parsedLat !== null && parsedLng !== null) {
        latitude = parsedLat;
        longitude = parsedLng;
        coordSource = 'file';
      } else if (canonicalAddress && geocache.has(canonicalAddress)) {
        const geo = geocache.get(canonicalAddress)!;
        if (geo.lat !== null && geo.lng !== null && geo.source === 'nominatim') {
          latitude = geo.lat;
          longitude = geo.lng;
          coordSource = 'nominatim';
          coordDisplayName = geo.displayName;
        }
      }

      const hasMissingCode = !codigoKey;
      const isUnassigned = isUnassignedExecutive(executivo);
      const isVacant = isVacantByStatusOrExec(status, executivo);

      const divergenceReasons: string[] = [];
      if (hasMissingCode) {
        divergenceReasons.push('Código do imóvel ausente (COD_IMOVEL / CD_IMOVEL)');
      }
      if (!enderecoCompleto) {
        divergenceReasons.push('Endereço ausente');
      }
      if (mapping.latitude && mapping.longitude && ((rawLat && parsedLat === null) || (rawLng && parsedLng === null))) {
        divergenceReasons.push('Coordenada inválida no arquivo original');
      }
      if (codigoKey) {
        keyCounts.set(codigoKey, (keyCounts.get(codigoKey) ?? 0) + 1);
      }

      records.push({
        id: `${batch.id}::${sheetStats.sheetName}::${rawRow.rowNumber}`,
        batchId: batch.id,
        sourceFileName: batch.fileName,
        periodKey: batch.periodKey,
        periodLabel: batch.periodLabel,
        sheetName: sheetStats.sheetName,
        rawRowNumber: rawRow.rowNumber,
        codigoImovel,
        codigoKey,
        endereco,
        numero,
        complemento,
        bairro,
        cidade,
        uf,
        cep,
        enderecoCompleto,
        canonicalAddress,
        executivo,
        coordenador,
        carteira,
        status,
        regional,
        tipoImovel,
        observacoes,
        latitude,
        longitude,
        hasCoordinates: latitude !== null && longitude !== null,
        coordSource,
        coordDisplayName,
        isVacant,
        isUnassigned,
        hasMissingCode,
        duplicateCountInBatch: 1,
        isDuplicateInBatch: false,
        hasDivergence: divergenceReasons.length > 0,
        divergenceReasons,
        rawValues: vals,
      });
    }
  }

  // Flag duplicates and conflicting duplicate attributes
  const byKey = new Map<string, NormalizedRecord[]>();
  for (const rec of records) {
    if (!rec.codigoKey) continue;
    const group = byKey.get(rec.codigoKey) ?? [];
    group.push(rec);
    byKey.set(rec.codigoKey, group);
  }

  for (const rec of records) {
    if (!rec.codigoKey) continue;
    const count = keyCounts.get(rec.codigoKey) ?? 1;
    rec.duplicateCountInBatch = count;
    if (count > 1) {
      rec.isDuplicateInBatch = true;
      rec.hasDivergence = true;
      const group = byKey.get(rec.codigoKey) ?? [];
      const distinctExecs = new Set(group.map((g) => normalizeText(g.executivo)).filter(Boolean));
      const distinctCart = new Set(group.map((g) => normalizeText(g.carteira)).filter(Boolean));
      const distinctAddr = new Set(group.map((g) => g.canonicalAddress).filter(Boolean));
      if (distinctExecs.size > 1) {
        rec.divergenceReasons.push(`Duplicidade com executivos conflitantes (${distinctExecs.size})`);
      } else if (distinctCart.size > 1) {
        rec.divergenceReasons.push(`Duplicidade com carteiras conflitantes (${distinctCart.size})`);
      } else if (distinctAddr.size > 1) {
        rec.divergenceReasons.push(`Duplicidade com endereços conflitantes (${distinctAddr.size})`);
      } else {
        rec.divergenceReasons.push(`Código duplicado na base (${count} ocorrências)`);
      }
    }
  }

  return records;
}

export function comparePeriods(
  baseBatch: ImportBatch,
  baseRecords: NormalizedRecord[],
  targetBatch: ImportBatch,
  targetRecords: NormalizedRecord[]
): ComparisonResult {
  const baseByKey = new Map<string, NormalizedRecord[]>();
  const targetByKey = new Map<string, NormalizedRecord[]>();
  let semChaveBase = 0;
  let semChaveTarget = 0;

  for (const r of baseRecords) {
    if (!r.codigoKey) {
      semChaveBase++;
      continue;
    }
    const list = baseByKey.get(r.codigoKey) ?? [];
    list.push(r);
    baseByKey.set(r.codigoKey, list);
  }

  for (const r of targetRecords) {
    if (!r.codigoKey) {
      semChaveTarget++;
      continue;
    }
    const list = targetByKey.get(r.codigoKey) ?? [];
    list.push(r);
    targetByKey.set(r.codigoKey, list);
  }

  const allKeys = new Set<string>([...baseByKey.keys(), ...targetByKey.keys()]);
  const items: ComparisonItem[] = [];

  let mantidos = 0;
  let transferidos = 0;
  let mudancaExecutivo = 0;
  let mudancaCarteira = 0;
  let novos = 0;
  let removidos = 0;
  let vagos = 0;
  let divergentes = 0;

  const comparableFields: Array<{ key: keyof NormalizedRecord; label: string }> = [
    { key: 'executivo', label: 'Executivo' },
    { key: 'coordenador', label: 'Coordenador' },
    { key: 'carteira', label: 'Carteira' },
    { key: 'status', label: 'Status' },
    { key: 'cidade', label: 'Cidade' },
    { key: 'uf', label: 'UF' },
    { key: 'enderecoCompleto', label: 'Endereço' },
  ];

  for (const key of allKeys) {
    const baseGroup = baseByKey.get(key) ?? [];
    const targetGroup = targetByKey.get(key) ?? [];
    const baseRec = baseGroup[0] ?? null;
    const targetRec = targetGroup[0] ?? null;
    const divergenceNotes: string[] = [];

    if (baseGroup.length > 1) {
      divergenceNotes.push(`Código duplicado na base anterior (${baseGroup.length}x em ${baseBatch.periodLabel})`);
    }
    if (targetGroup.length > 1) {
      divergenceNotes.push(`Código duplicado na base atual (${targetGroup.length}x em ${targetBatch.periodLabel})`);
    }

    const categories: MovementType[] = [];
    const diffs: FieldDiff[] = [];
    let classification: MovementType = 'mantido';

    if (!baseRec && targetRec) {
      classification = 'novo';
      categories.push('novo');
      novos++;
      if (targetRec.isVacant) {
        categories.push('vago');
        vagos++;
      }
      if (divergenceNotes.length > 0 || targetRec.hasDivergence) {
        categories.push('divergente');
        divergentes++;
        divergenceNotes.push(...targetRec.divergenceReasons.filter((d) => !divergenceNotes.includes(d)));
      }
    } else if (baseRec && !targetRec) {
      classification = 'removido';
      categories.push('removido');
      removidos++;
      if (divergenceNotes.length > 0) {
        categories.push('divergente');
        divergentes++;
      }
    } else if (baseRec && targetRec) {
      for (const f of comparableFields) {
        const beforeVal = String(baseRec[f.key] ?? '').trim();
        const afterVal = String(targetRec[f.key] ?? '').trim();
        if (normalizeText(beforeVal) !== normalizeText(afterVal)) {
          diffs.push({
            field: f.key,
            label: f.label,
            before: beforeVal || '(vazio)',
            after: afterVal || '(vazio)',
          });
        }
      }

      const execChanged = normalizeText(baseRec.executivo) !== normalizeText(targetRec.executivo);
      const cartChanged = normalizeText(baseRec.carteira) !== normalizeText(targetRec.carteira);

      if (execChanged) {
        categories.push('mudanca_executivo');
        mudancaExecutivo++;
      }
      if (cartChanged) {
        categories.push('mudanca_carteira');
        mudancaCarteira++;
      }
      if (execChanged || cartChanged) {
        categories.push('transferido');
        transferidos++;
        classification = 'transferido';
      } else {
        classification = 'mantido';
        categories.push('mantido');
        mantidos++;
      }

      if (targetRec.isVacant) {
        categories.push('vago');
        vagos++;
      }

      if (divergenceNotes.length > 0 || targetRec.hasDivergence || baseGroup.length > 1 || targetGroup.length > 1) {
        categories.push('divergente');
        divergentes++;
        if (targetRec.hasDivergence) {
          for (const d of targetRec.divergenceReasons) {
            if (!divergenceNotes.includes(d)) divergenceNotes.push(d);
          }
        }
      }
    }

    const ref = targetRec ?? baseRec!;
    items.push({
      id: `${baseBatch.id}__${targetBatch.id}::${key}`,
      codigoKey: key,
      codigoImovel: ref.codigoImovel || key,
      classification,
      categories,
      baseRecord: baseRec,
      targetRecord: targetRec,
      diffs,
      divergenceNotes,
      enderecoCompleto: targetRec?.enderecoCompleto || baseRec?.enderecoCompleto || '',
      cidade: targetRec?.cidade || baseRec?.cidade || '',
      uf: targetRec?.uf || baseRec?.uf || '',
      executivoAntes: baseRec?.executivo || '',
      executivoDepois: targetRec?.executivo || '',
      carteiraAntes: baseRec?.carteira || '',
      carteiraDepois: targetRec?.carteira || '',
      coordenadorAntes: baseRec?.coordenador || '',
      coordenadorDepois: targetRec?.coordenador || '',
      statusAntes: baseRec?.status || '',
      statusDepois: targetRec?.status || '',
    });
  }

  // Flag unmatched records without primary key explicitly so nothing is hidden
  if (semChaveBase > 0 || semChaveTarget > 0) {
    divergentes += semChaveBase + semChaveTarget;
  }

  return {
    baseBatchId: baseBatch.id,
    basePeriodLabel: baseBatch.periodLabel,
    baseFileName: baseBatch.fileName,
    targetBatchId: targetBatch.id,
    targetPeriodLabel: targetBatch.periodLabel,
    targetFileName: targetBatch.fileName,
    items,
    counts: {
      totalComparados: items.length,
      mantidos,
      transferidos,
      mudancaExecutivo,
      mudancaCarteira,
      novos,
      removidos,
      vagos,
      divergentes,
      semChaveBase,
      semChaveTarget,
    },
  };
}

export function applyGlobalFilters(
  records: NormalizedRecord[],
  filters: GlobalFilters
): NormalizedRecord[] {
  const query = normalizeText(filters.search);
  return records.filter((rec) => {
    if (filters.cidade && rec.cidade !== filters.cidade) return false;
    if (filters.uf && rec.uf !== filters.uf) return false;
    if (filters.executivo) {
      if (filters.executivo === '__SEM_RESPONSAVEL__') {
        if (!rec.isUnassigned) return false;
      } else if (rec.executivo !== filters.executivo) {
        return false;
      }
    }
    if (filters.coordenador && rec.coordenador !== filters.coordenador) return false;
    if (filters.carteira && rec.carteira !== filters.carteira) return false;
    if (filters.regional && rec.regional !== filters.regional) return false;
    if (filters.statusFilter) {
      if (filters.statusFilter === 'vago' && !rec.isVacant) return false;
      if (filters.statusFilter === 'sem_responsavel' && !rec.isUnassigned) return false;
      if (filters.statusFilter === 'divergente' && !rec.hasDivergence) return false;
      if (filters.statusFilter === 'duplicado' && !rec.isDuplicateInBatch) return false;
      if (filters.statusFilter === 'com_coordenada' && !rec.hasCoordinates) return false;
      if (filters.statusFilter === 'sem_coordenada' && rec.hasCoordinates) return false;
    }
    if (query) {
      const hay = normalizeText(
        `${rec.codigoImovel} ${rec.enderecoCompleto} ${rec.bairro} ${rec.cidade} ${rec.uf} ${rec.cep} ${rec.executivo} ${rec.coordenador} ${rec.carteira} ${rec.regional} ${rec.status}`
      );
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function computeDashboardKPIs(
  records: NormalizedRecord[],
  comparison: ComparisonResult | null
): DashboardKPIs {
  const uniqueKeys = new Set<string>();
  const uniqueAddresses = new Set<string>();
  const executives = new Set<string>();
  const portfolios = new Set<string>();
  const cities = new Set<string>();

  let semResponsavel = 0;
  let divergencias = 0;
  let vagos = 0;
  let comCoordenadas = 0;
  let semCoordenadas = 0;
  let duplicidades = 0;

  for (const r of records) {
    if (r.codigoKey) uniqueKeys.add(r.codigoKey);
    if (r.canonicalAddress) uniqueAddresses.add(r.canonicalAddress);
    if (r.executivo && !r.isUnassigned) executives.add(r.executivo);
    if (r.carteira) portfolios.add(r.carteira);
    if (r.cidade) cities.add(r.uf ? `${r.cidade} - ${r.uf}` : r.cidade);
    if (r.isUnassigned) semResponsavel++;
    if (r.hasDivergence) divergencias++;
    if (r.isVacant) vagos++;
    if (r.hasCoordinates) comCoordenadas++;
    else semCoordenadas++;
    if (r.isDuplicateInBatch) duplicidades++;
  }

  return {
    totalRegistros: records.length,
    imoveisUnicos: uniqueKeys.size,
    enderecosUnicos: uniqueAddresses.size,
    executivos: executives.size,
    carteiras: portfolios.size,
    cidades: cities.size,
    transferidos: comparison?.counts.transferidos ?? 0,
    novos: comparison?.counts.novos ?? 0,
    semResponsavel,
    divergencias,
    vagos,
    removidos: comparison?.counts.removidos ?? 0,
    comCoordenadas,
    semCoordenadas,
    duplicidades,
  };
}

export function computeExecutiveProfiles(
  records: NormalizedRecord[],
  comparison: ComparisonResult | null
): ExecutiveProfile[] {
  const map = new Map<string, NormalizedRecord[]>();
  for (const r of records) {
    const execName = r.isUnassigned ? 'Sem responsável' : r.executivo.trim();
    const list = map.get(execName) ?? [];
    list.push(r);
    map.set(execName, list);
  }

  const profiles: ExecutiveProfile[] = [];
  for (const [name, recs] of map.entries()) {
    const uniqueKeys = new Set<string>();
    const uniqueAddr = new Set<string>();
    const coordsSet = new Set<string>();
    const cartSet = new Set<string>();
    const citySet = new Set<string>();
    const ufSet = new Set<string>();
    let vagos = 0;
    let divergencias = 0;
    let comCoordenadas = 0;

    for (const r of recs) {
      if (r.codigoKey) uniqueKeys.add(r.codigoKey);
      if (r.canonicalAddress) uniqueAddr.add(r.canonicalAddress);
      if (r.coordenador) coordsSet.add(r.coordenador);
      if (r.carteira) cartSet.add(r.carteira);
      if (r.cidade) citySet.add(r.uf ? `${r.cidade} (${r.uf})` : r.cidade);
      if (r.uf) ufSet.add(r.uf);
      if (r.isVacant) vagos++;
      if (r.hasDivergence) divergencias++;
      if (r.hasCoordinates) comCoordenadas++;
    }

    let recebidos = 0;
    let transferidos = 0;
    let novos = 0;
    let removidos = 0;
    const movimentacoes: ComparisonItem[] = [];

    if (comparison) {
      const normName = normalizeText(name);
      for (const item of comparison.items) {
        const beforeMatch =
          name === 'Sem responsável'
            ? !item.executivoAntes || isUnassignedExecutive(item.executivoAntes)
            : normalizeText(item.executivoAntes) === normName;
        const afterMatch =
          name === 'Sem responsável'
            ? !item.executivoDepois || isUnassignedExecutive(item.executivoDepois)
            : normalizeText(item.executivoDepois) === normName;

        if (item.classification === 'novo' && afterMatch) {
          novos++;
          movimentacoes.push(item);
        } else if (item.classification === 'removido' && beforeMatch) {
          removidos++;
          movimentacoes.push(item);
        } else if (item.categories.includes('mudanca_executivo')) {
          if (afterMatch && !beforeMatch) {
            recebidos++;
            movimentacoes.push(item);
          } else if (beforeMatch && !afterMatch) {
            transferidos++;
            movimentacoes.push(item);
          }
        } else if (item.categories.includes('mudanca_carteira') && afterMatch) {
          movimentacoes.push(item);
        }
      }
    }

    profiles.push({
      name,
      coordenadores: Array.from(coordsSet).sort(),
      carteiras: Array.from(cartSet).sort(),
      totalImoveis: recs.length,
      imoveisUnicos: uniqueKeys.size,
      enderecosUnicos: uniqueAddr.size,
      cidades: Array.from(citySet).sort(),
      ufs: Array.from(ufSet).sort(),
      vagos,
      divergencias,
      comCoordenadas,
      recebidos,
      transferidos,
      novos,
      removidos,
      records: recs,
      movimentacoes,
    });
  }

  return profiles.sort((a, b) => {
    if (a.name === 'Sem responsável') return 1;
    if (b.name === 'Sem responsável') return -1;
    return b.totalImoveis - a.totalImoveis;
  });
}

export function computePortfolioSummaries(
  records: NormalizedRecord[],
  comparison: ComparisonResult | null
): PortfolioSummary[] {
  const map = new Map<string, NormalizedRecord[]>();
  for (const r of records) {
    const key = r.carteira.trim() || 'Sem carteira';
    const list = map.get(key) ?? [];
    list.push(r);
    map.set(key, list);
  }

  const summaries: PortfolioSummary[] = [];
  for (const [name, recs] of map.entries()) {
    const uniqueKeys = new Set<string>();
    const uniqueAddr = new Set<string>();
    const execSet = new Set<string>();
    const coordSet = new Set<string>();
    const citySet = new Set<string>();
    let vagos = 0;
    let semResponsavel = 0;
    let divergencias = 0;

    for (const r of recs) {
      if (r.codigoKey) uniqueKeys.add(r.codigoKey);
      if (r.canonicalAddress) uniqueAddr.add(r.canonicalAddress);
      if (r.executivo && !r.isUnassigned) execSet.add(r.executivo);
      if (r.coordenador) coordSet.add(r.coordenador);
      if (r.cidade) citySet.add(r.cidade);
      if (r.isVacant) vagos++;
      if (r.isUnassigned) semResponsavel++;
      if (r.hasDivergence) divergencias++;
    }

    let recebidos = 0;
    let transferidos = 0;
    let novos = 0;
    let removidos = 0;

    if (comparison) {
      const normName = normalizeText(name);
      for (const item of comparison.items) {
        const beforeMatch =
          name === 'Sem carteira'
            ? !item.carteiraAntes
            : normalizeText(item.carteiraAntes) === normName;
        const afterMatch =
          name === 'Sem carteira'
            ? !item.carteiraDepois
            : normalizeText(item.carteiraDepois) === normName;

        if (item.classification === 'novo' && afterMatch) novos++;
        else if (item.classification === 'removido' && beforeMatch) removidos++;
        else if (item.categories.includes('mudanca_carteira')) {
          if (afterMatch && !beforeMatch) recebidos++;
          else if (beforeMatch && !afterMatch) transferidos++;
        }
      }
    }

    summaries.push({
      name,
      totalImoveis: recs.length,
      imoveisUnicos: uniqueKeys.size,
      enderecosUnicos: uniqueAddr.size,
      executivos: Array.from(execSet).sort(),
      coordenadores: Array.from(coordSet).sort(),
      cidades: Array.from(citySet).sort(),
      vagos,
      semResponsavel,
      divergencias,
      recebidos,
      transferidos,
      novos,
      removidos,
      records: recs,
    });
  }

  return summaries.sort((a, b) => {
    if (a.name === 'Sem carteira') return 1;
    if (b.name === 'Sem carteira') return -1;
    return b.totalImoveis - a.totalImoveis;
  });
}

export function buildAuditEvents(
  records: NormalizedRecord[],
  comparison: ComparisonResult | null
): AuditEvent[] {
  const events: AuditEvent[] = [];

  if (comparison) {
    const pairLabel = `${comparison.basePeriodLabel} → ${comparison.targetPeriodLabel}`;
    for (const item of comparison.items) {
      const orig = item.targetRecord
        ? `${item.targetRecord.sourceFileName} · ${item.targetRecord.sheetName} · Linha ${item.targetRecord.rawRowNumber}`
        : item.baseRecord
        ? `${item.baseRecord.sourceFileName} · ${item.baseRecord.sheetName} · Linha ${item.baseRecord.rawRowNumber}`
        : '';

      if (item.categories.includes('mudanca_executivo')) {
        events.push({
          id: `audit-exec-${item.id}`,
          timestamp: item.targetRecord?.periodKey || '',
          periodLabel: comparison.targetPeriodLabel,
          comparisonPair: pairLabel,
          type: 'mudanca_executivo',
          severity: 'media',
          codigoImovel: item.codigoImovel,
          descricao: `Executivo alterado de "${item.executivoAntes || 'vazio'}" para "${item.executivoDepois || 'vazio'}"`,
          campo: 'Executivo',
          valorAnterior: item.executivoAntes || '(vazio)',
          valorAtual: item.executivoDepois || '(vazio)',
          origem: orig,
          recordRefId: item.targetRecord?.id || item.baseRecord?.id,
        });
      }

      if (item.categories.includes('mudanca_carteira')) {
        events.push({
          id: `audit-cart-${item.id}`,
          timestamp: item.targetRecord?.periodKey || '',
          periodLabel: comparison.targetPeriodLabel,
          comparisonPair: pairLabel,
          type: 'mudanca_carteira',
          severity: 'media',
          codigoImovel: item.codigoImovel,
          descricao: `Carteira alterada de "${item.carteiraAntes || 'vazio'}" para "${item.carteiraDepois || 'vazio'}"`,
          campo: 'Carteira',
          valorAnterior: item.carteiraAntes || '(vazio)',
          valorAtual: item.carteiraDepois || '(vazio)',
          origem: orig,
          recordRefId: item.targetRecord?.id || item.baseRecord?.id,
        });
      }

      if (item.classification === 'novo') {
        events.push({
          id: `audit-novo-${item.id}`,
          timestamp: item.targetRecord?.periodKey || '',
          periodLabel: comparison.targetPeriodLabel,
          comparisonPair: pairLabel,
          type: 'novo_imovel',
          severity: 'info',
          codigoImovel: item.codigoImovel,
          descricao: `Novo imóvel identificado em ${comparison.targetPeriodLabel}${item.executivoDepois ? ` · Executivo: ${item.executivoDepois}` : ''}`,
          origem: orig,
          recordRefId: item.targetRecord?.id,
        });
      }

      if (item.classification === 'removido') {
        events.push({
          id: `audit-rem-${item.id}`,
          timestamp: item.baseRecord?.periodKey || '',
          periodLabel: comparison.targetPeriodLabel,
          comparisonPair: pairLabel,
          type: 'removido',
          severity: 'alta',
          codigoImovel: item.codigoImovel,
          descricao: `Imóvel presente em ${comparison.basePeriodLabel} não localizado em ${comparison.targetPeriodLabel}`,
          origem: orig,
          recordRefId: item.baseRecord?.id,
        });
      }

      if (item.divergenceNotes.length > 0) {
        events.push({
          id: `audit-div-${item.id}`,
          timestamp: item.targetRecord?.periodKey || item.baseRecord?.periodKey || '',
          periodLabel: comparison.targetPeriodLabel,
          comparisonPair: pairLabel,
          type: 'divergencia_cadastral',
          severity: 'alta',
          codigoImovel: item.codigoImovel,
          descricao: item.divergenceNotes.join(' · '),
          origem: orig,
          recordRefId: item.targetRecord?.id || item.baseRecord?.id,
        });
      }
    }
  }

  // Record-level integrity issues on current active records
  for (const r of records) {
    const orig = `${r.sourceFileName} · ${r.sheetName} · Linha ${r.rawRowNumber}`;
    if (r.hasMissingCode) {
      events.push({
        id: `audit-nokey-${r.id}`,
        timestamp: r.periodKey,
        periodLabel: r.periodLabel,
        type: 'chave_ausente',
        severity: 'alta',
        codigoImovel: '(sem código)',
        descricao: 'Registro sem COD_IMOVEL / CD_IMOVEL. Não foi possível cruzar entre bases mensais.',
        origem: orig,
        recordRefId: r.id,
      });
    } else if (r.isDuplicateInBatch && !comparison) {
      events.push({
        id: `audit-dup-${r.id}`,
        timestamp: r.periodKey,
        periodLabel: r.periodLabel,
        type: 'duplicidade',
        severity: 'media',
        codigoImovel: r.codigoImovel,
        descricao: r.divergenceReasons.join(' · '),
        origem: orig,
        recordRefId: r.id,
      });
    }

    if (r.isVacant && !comparison) {
      events.push({
        id: `audit-vac-${r.id}`,
        timestamp: r.periodKey,
        periodLabel: r.periodLabel,
        type: 'vago',
        severity: 'baixa',
        codigoImovel: r.codigoImovel || '(sem código)',
        descricao: r.isUnassigned
          ? 'Imóvel sem executivo responsável atribuído'
          : `Imóvel sinalizado como vago (status: ${r.status})`,
        origem: orig,
        recordRefId: r.id,
      });
    }
  }

  return events;
}
