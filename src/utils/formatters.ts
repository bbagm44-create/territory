import * as XLSX from 'xlsx';

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeHeaderKey(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const MONTH_MAP: Record<string, { num: string; label: string }> = {
  JANEIRO: { num: '01', label: 'Janeiro' },
  JAN: { num: '01', label: 'Janeiro' },
  FEVEREIRO: { num: '02', label: 'Fevereiro' },
  FEV: { num: '02', label: 'Fevereiro' },
  MARCO: { num: '03', label: 'Março' },
  MAR: { num: '03', label: 'Março' },
  ABRIL: { num: '04', label: 'Abril' },
  ABR: { num: '04', label: 'Abril' },
  MAIO: { num: '05', label: 'Maio' },
  MAI: { num: '05', label: 'Maio' },
  JUNHO: { num: '06', label: 'Junho' },
  JUN: { num: '06', label: 'Junho' },
  JULHO: { num: '07', label: 'Julho' },
  JUL: { num: '07', label: 'Julho' },
  AGOSTO: { num: '08', label: 'Agosto' },
  AGO: { num: '08', label: 'Agosto' },
  SETEMBRO: { num: '09', label: 'Setembro' },
  SET: { num: '09', label: 'Setembro' },
  OUTUBRO: { num: '10', label: 'Outubro' },
  OUT: { num: '10', label: 'Outubro' },
  NOVEMBRO: { num: '11', label: 'Novembro' },
  NOV: { num: '11', label: 'Novembro' },
  DEZEMBRO: { num: '12', label: 'Dezembro' },
  DEZ: { num: '12', label: 'Dezembro' },
};

const MONTH_NUM_TO_LABEL: Record<string, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

export function detectPeriodFromFileName(fileName: string): {
  periodKey: string;
  periodLabel: string;
} {
  const normalized = normalizeText(fileName.replace(/\.[^.]+$/, ''));
  const yearMatch = normalized.match(/\b(20\d{2})\b/);
  const fallbackYear = String(new Date().getFullYear());
  const year = yearMatch ? yearMatch[1] : fallbackYear;

  for (const [token, info] of Object.entries(MONTH_MAP)) {
    const regex = new RegExp(`\\b${token}\\b`);
    if (regex.test(normalized)) {
      return {
        periodKey: `${year}-${info.num}`,
        periodLabel: `${info.label} ${year}`,
      };
    }
  }

  // Try numeric YYYY-MM or MM-YYYY
  const yyyymm = fileName.match(/(20\d{2})[-_./](0?[1-9]|1[0-2])\b/);
  if (yyyymm) {
    const mm = yyyymm[2].padStart(2, '0');
    return {
      periodKey: `${yyyymm[1]}-${mm}`,
      periodLabel: `${MONTH_NUM_TO_LABEL[mm] || mm} ${yyyymm[1]}`,
    };
  }

  const mmyyyy = fileName.match(/\b(0?[1-9]|1[0-2])[-_./](20\d{2})\b/);
  if (mmyyyy) {
    const mm = mmyyyy[1].padStart(2, '0');
    return {
      periodKey: `${mmyyyy[2]}-${mm}`,
      periodLabel: `${MONTH_NUM_TO_LABEL[mm] || mm} ${mmyyyy[2]}`,
    };
  }

  const cleanBase = fileName.replace(/\.[^.]+$/, '');
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return {
    periodKey: `${now.getFullYear()}-${mm}-${cleanBase.slice(0, 12).toUpperCase().replace(/\W+/g, '')}`,
    periodLabel: cleanBase,
  };
}

export function periodKeyToLabel(periodKey: string): string {
  const match = periodKey.match(/^(20\d{2})-(0[1-9]|1[0-2])$/);
  if (match) {
    return `${MONTH_NUM_TO_LABEL[match[2]]} ${match[1]}`;
  }
  return periodKey;
}

export function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Dados';
}

export function downloadXlsx(
  sheets: Array<{ name: string; rows: Array<Record<string, unknown>> }>,
  fileName: string
): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws =
      sheet.rows.length > 0
        ? XLSX.utils.json_to_sheet(sheet.rows)
        : XLSX.utils.aoa_to_sheet([['Sem registros para os filtros selecionados']]);
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(sheet.name));
  }
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function downloadCsv(
  rows: Array<Record<string, unknown>>,
  fileName: string
): void {
  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([['Sem registros']]);
  const csv = XLSX.utils.sheet_to_csv(ws, { FS: ';' });
  const bom = '\uFEFF';
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
