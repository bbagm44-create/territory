import { CanonicalFieldDef, CanonicalFieldKey, SheetColumnMapping } from '../types/territory';
import { normalizeHeaderKey, normalizeText } from './formatters';

export const CANONICAL_FIELDS: CanonicalFieldDef[] = [
  {
    key: 'codigoImovel',
    label: 'Código do Imóvel',
    description: 'Identificador prioritário para cruzamento mensal (COD_IMOVEL / CD_IMOVEL).',
    priority: true,
    aliases: [
      'COD_IMOVEL',
      'CD_IMOVEL',
      'CODIGO_IMOVEL',
      'CODIGO_DO_IMOVEL',
      'COD_IMV',
      'ID_IMOVEL',
      'CD_IMV',
      'COD_UNIDADE',
      'COD_SITE',
      'CODIGO_SITE',
      'COD_ENDERECO',
      'CD_ENDERECO',
      'COD_PREDIO',
      'CD_PREDIO',
      'COD_EDIFICIO',
      'MATRICULA',
      'COD',
      'CODIGO',
      'ID',
    ],
  },
  {
    key: 'endereco',
    label: 'Endereço / Logradouro',
    description: 'Nome da rua, avenida ou endereço completo do imóvel.',
    priority: true,
    aliases: [
      'ENDERECO',
      'ENDERECO_COMPLETO',
      'END_COMPLETO',
      'LOGRADOURO',
      'RUA',
      'NOME_LOGRADOURO',
      'END',
      'ADDRESS',
      'DIRECAO',
      'LOCAL',
      'LOCALIZACAO',
      'NM_LOGRADOURO',
      'DS_ENDERECO',
      'DESCRICAO_ENDERECO',
    ],
  },
  {
    key: 'numero',
    label: 'Número',
    description: 'Número predial do imóvel.',
    priority: false,
    aliases: ['NUMERO', 'NUM', 'NR', 'NRO', 'NR_ENDERECO', 'NUM_IMOVEL', 'NR_IMOVEL', 'NUMBER'],
  },
  {
    key: 'complemento',
    label: 'Complemento',
    description: 'Torre, bloco, sala ou complemento de endereço.',
    priority: false,
    aliases: ['COMPLEMENTO', 'COMPL', 'COMP', 'DS_COMPLEMENTO', 'BLOCO', 'TORRE'],
  },
  {
    key: 'bairro',
    label: 'Bairro',
    description: 'Bairro ou distrito do imóvel.',
    priority: false,
    aliases: ['BAIRRO', 'NM_BAIRRO', 'DISTRITO', 'NEIGHBORHOOD', 'SETOR'],
  },
  {
    key: 'cidade',
    label: 'Cidade / Município',
    description: 'Cidade ou município onde o imóvel está localizado.',
    priority: true,
    aliases: [
      'CIDADE',
      'MUNICIPIO',
      'NM_CIDADE',
      'NM_MUNICIPIO',
      'LOCALIDADE',
      'CITY',
      'DS_CIDADE',
      'PRACA',
    ],
  },
  {
    key: 'uf',
    label: 'UF / Estado',
    description: 'Sigla do estado (ex.: SP, RJ, MG).',
    priority: false,
    aliases: ['UF', 'ESTADO', 'SG_UF', 'STATE', 'SIGLA_UF', 'COD_UF'],
  },
  {
    key: 'cep',
    label: 'CEP',
    description: 'Código de endereçamento postal.',
    priority: false,
    aliases: ['CEP', 'NR_CEP', 'CD_CEP', 'CODIGO_POSTAL', 'POSTAL_CODE'],
  },
  {
    key: 'executivo',
    label: 'Executivo Responsável',
    description: 'Profissional responsável pelo imóvel na carteira comercial.',
    priority: true,
    aliases: [
      'EXECUTIVO',
      'NOME_EXECUTIVO',
      'NM_EXECUTIVO',
      'EXECUTIVO_RESPONSAVEL',
      'RESPONSAVEL',
      'CONSULTOR',
      'NOME_CONSULTOR',
      'VENDEDOR',
      'GERENTE_DE_CONTA',
      'GERENTE_CONTA',
      'OWNER',
      'AGENTE',
      'REPRESENTANTE',
      'COLABORADOR',
      'EXEC',
    ],
  },
  {
    key: 'coordenador',
    label: 'Coordenador',
    description: 'Coordenador ou gestor imediato do executivo.',
    priority: false,
    aliases: [
      'COORDENADOR',
      'NOME_COORDENADOR',
      'NM_COORDENADOR',
      'COORD',
      'SUPERVISOR',
      'GERENTE',
      'NOME_GERENTE',
      'LIDER',
      'GESTOR',
    ],
  },
  {
    key: 'carteira',
    label: 'Carteira',
    description: 'Carteira comercial, segmento ou cluster do imóvel.',
    priority: true,
    aliases: [
      'CARTEIRA',
      'NOME_CARTEIRA',
      'NM_CARTEIRA',
      'DS_CARTEIRA',
      'SEGMENTO',
      'CLUSTER',
      'CANAL',
      'TIPO_CARTEIRA',
      'PORTFOLIO',
      'CARTEIRA_COMERCIAL',
      'GRUPAMENTO',
    ],
  },
  {
    key: 'status',
    label: 'Status / Situação',
    description: 'Status cadastral ou de ocupação (ex.: Ativo, Vago, Pendente).',
    priority: false,
    aliases: [
      'STATUS',
      'SITUACAO',
      'STATUS_IMOVEL',
      'SITUACAO_IMOVEL',
      'OCUPACAO',
      'DISPONIBILIDADE',
      'CONDICAO',
      'STATUS_CARTEIRA',
      'DS_STATUS',
      'ESTADO_IMOVEL',
      'OBSERVACAO_STATUS',
    ],
  },
  {
    key: 'regional',
    label: 'Regional / Diretoria',
    description: 'Regional comercial, área ou diretoria territorial.',
    priority: false,
    aliases: [
      'REGIONAL',
      'REGIAO',
      'AREA',
      'DIRETORIA',
      'UNIDADE_NEGOCIO',
      'TERRITORIO',
      'MACRO_REGIAO',
      'OPERADORA',
      'FILIAL',
      'UNIDADE',
    ],
  },
  {
    key: 'tipoImovel',
    label: 'Tipo / Tipologia',
    description: 'Tipologia do imóvel (ex.: Residencial, Comercial, MDU).',
    priority: false,
    aliases: [
      'TIPO_IMOVEL',
      'TIPOLOGIA',
      'TIPO',
      'CATEGORIA',
      'ESPECIE',
      'CLASSIFICACAO',
      'PERFIL',
      'TP_IMOVEL',
    ],
  },
  {
    key: 'latitude',
    label: 'Latitude',
    description: 'Coordenada geográfica de latitude (formato decimal).',
    priority: false,
    aliases: ['LATITUDE', 'LAT', 'COORD_LAT', 'NR_LATITUDE', 'VL_LATITUDE', 'GEO_LAT'],
  },
  {
    key: 'longitude',
    label: 'Longitude',
    description: 'Coordenada geográfica de longitude (formato decimal).',
    priority: false,
    aliases: ['LONGITUDE', 'LNG', 'LON', 'LONG', 'COORD_LNG', 'COORD_LON', 'NR_LONGITUDE', 'VL_LONGITUDE', 'GEO_LNG', 'GEO_LON'],
  },
  {
    key: 'observacoes',
    label: 'Observações',
    description: 'Notas adicionais presentes na planilha.',
    priority: false,
    aliases: ['OBSERVACOES', 'OBSERVACAO', 'OBS', 'COMENTARIO', 'COMENTARIOS', 'NOTAS', 'JUSTIFICATIVA', 'MOTIVO'],
  },
];

export function autoMapColumns(headers: string[]): SheetColumnMapping {
  const mapping: SheetColumnMapping = {};
  const usedHeaders = new Set<string>();
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: normalizeHeaderKey(h),
  }));

  // Pass 1: Exact match against priority-ordered aliases
  for (const field of CANONICAL_FIELDS) {
    for (const alias of field.aliases) {
      const match = normalizedHeaders.find(
        (h) => !usedHeaders.has(h.raw) && h.norm === alias
      );
      if (match) {
        mapping[field.key] = match.raw;
        usedHeaders.add(match.raw);
        break;
      }
    }
  }

  // Pass 2: Safe substring match for remaining unmapped fields
  for (const field of CANONICAL_FIELDS) {
    if (mapping[field.key]) continue;
    // Skip very short aliases during substring matching to prevent false positives
    const safeAliases = field.aliases.filter((a) => a.length >= 4);
    for (const alias of safeAliases) {
      const match = normalizedHeaders.find(
        (h) => !usedHeaders.has(h.raw) && h.norm.includes(alias)
      );
      if (match) {
        // Avoid matching "COD_EXECUTIVO" as "EXECUTIVO" if possible when checking executive
        if (field.key === 'executivo' && /^(COD|CD|ID|EMAIL|TEL|CPF|MAT)_/.test(match.norm)) {
          continue;
        }
        if (field.key === 'coordenador' && /^(COD|CD|ID|EMAIL|TEL|CPF|MAT)_/.test(match.norm)) {
          continue;
        }
        if (field.key === 'carteira' && /^(COD|CD|ID)_/.test(match.norm)) {
          continue;
        }
        if (field.key === 'cidade' && /^(COD|CD|ID)_/.test(match.norm)) {
          continue;
        }
        mapping[field.key] = match.raw;
        usedHeaders.add(match.raw);
        break;
      }
    }
  }

  return mapping;
}

export function getEffectiveMapping(
  autoMapping: SheetColumnMapping,
  manualMapping?: SheetColumnMapping
): SheetColumnMapping {
  if (!manualMapping) return autoMapping;
  const merged: SheetColumnMapping = { ...autoMapping };
  for (const field of CANONICAL_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(manualMapping, field.key)) {
      const value = manualMapping[field.key];
      if (!value || value === '__NONE__') {
        delete merged[field.key];
      } else {
        merged[field.key] = value;
      }
    }
  }
  return merged;
}

export function parseCoordinate(
  value: unknown,
  type: 'lat' | 'lng'
): number | null {
  if (value === null || value === undefined || value === '') return null;
  let num: number;
  if (typeof value === 'number') {
    num = value;
  } else {
    const cleaned = String(value).trim().replace(',', '.').replace(/[^0-9.-]/g, '');
    if (!cleaned) return null;
    num = Number(cleaned);
  }
  if (!Number.isFinite(num) || num === 0) return null;
  if (type === 'lat' && (num < -90 || num > 90)) return null;
  if (type === 'lng' && (num < -180 || num > 180)) return null;
  return num;
}

const VACANCY_KEYWORDS = [
  'VAGO',
  'VACANTE',
  'VACANCIA',
  'SEM RESPONSAVEL',
  'SEM EXECUTIVO',
  'SEM DONO',
  'DISPONIVEL',
  'NAO ATRIBUIDO',
  'DESOCUPADO',
  'A DEFINIR',
  'INDEFINIDO',
  'PENDENTE ATRIBUICAO',
];

export function isVacantByStatusOrExec(status: string, executivo: string): boolean {
  const normStatus = normalizeText(status);
  const normExec = normalizeText(executivo);

  if (!normExec) return true;
  if (
    normExec === 'N A' ||
    normExec === 'NA' ||
    normExec === 'NULL' ||
    normExec === 'NONE' ||
    normExec === 'SEM' ||
    VACANCY_KEYWORDS.some((kw) => normExec.includes(kw))
  ) {
    return true;
  }
  if (normStatus && VACANCY_KEYWORDS.some((kw) => normStatus.includes(kw))) {
    return true;
  }
  return false;
}

export function isUnassignedExecutive(executivo: string): boolean {
  const normExec = normalizeText(executivo);
  if (!normExec) return true;
  return (
    normExec === 'N A' ||
    normExec === 'NA' ||
    normExec === 'NULL' ||
    normExec === 'NONE' ||
    normExec === 'VAGO' ||
    normExec === 'SEM RESPONSAVEL' ||
    normExec === 'SEM EXECUTIVO' ||
    normExec === 'SEM DONO' ||
    normExec === 'NAO ATRIBUIDO' ||
    normExec === 'A DEFINIR' ||
    normExec === 'INDEFINIDO'
  );
}

export function buildCanonicalFieldMap(headers: string[]): Map<CanonicalFieldKey, string> {
  const mapping = autoMapColumns(headers);
  const map = new Map<CanonicalFieldKey, string>();
  for (const [k, v] of Object.entries(mapping)) {
    if (v) map.set(k as CanonicalFieldKey, v);
  }
  return map;
}
