import * as XLSX from 'xlsx';
import { RawRowRecord, SheetIntegrityStats } from '../types/territory';
import { autoMapColumns } from '../utils/columnMatcher';

export interface WorkerParseRequest {
  fileName: string;
  fileType: 'xlsx' | 'xls' | 'csv';
  buffer: ArrayBuffer;
}

export interface ParsedSheetPayload {
  stats: SheetIntegrityStats;
  headers: string[];
  rows: RawRowRecord[];
}

export type WorkerResponseMessage =
  | {
      type: 'progress';
      percent: number;
      message: string;
      sheetName?: string;
    }
  | {
      type: 'complete';
      durationMs: number;
      sheets: ParsedSheetPayload[];
    }
  | {
      type: 'error';
      message: string;
    };

function cellToPreservedValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (value instanceof Date) {
    return value.toISOString().split('T')[0];
  }
  return String(value).trim();
}

function makeUniqueHeaders(rawHeaderRow: unknown[], colCount: number): string[] {
  const headers: string[] = [];
  const counts = new Map<string, number>();

  for (let c = 0; c < colCount; c++) {
    const raw = rawHeaderRow[c];
    let base = raw !== null && raw !== undefined ? String(raw).trim() : '';
    if (!base) {
      base = `COLUNA_${c + 1}`;
    }
    const existingCount = counts.get(base) ?? 0;
    counts.set(base, existingCount + 1);
    headers.push(existingCount === 0 ? base : `${base}_${existingCount + 1}`);
  }
  return headers;
}

function findHeaderRowIndex(matrix: unknown[][]): number {
  const scanLimit = Math.min(matrix.length, 15);
  let bestIndex = 0;
  let bestScore = -1;

  for (let r = 0; r < scanLimit; r++) {
    const row = matrix[r] || [];
    let nonEmpty = 0;
    let textCount = 0;
    for (const cell of row) {
      const s = cell !== null && cell !== undefined ? String(cell).trim() : '';
      if (s !== '') {
        nonEmpty++;
        if (Number.isNaN(Number(s.replace(',', '.')))) {
          textCount++;
        }
      }
    }
    // Prefer rows with multiple string-like column headers
    const score = nonEmpty * 2 + textCount;
    if (score > bestScore && nonEmpty >= 1) {
      bestScore = score;
      bestIndex = r;
    }
    // If first row already looks like a solid header (>= 3 text headers), accept immediately
    if (r === 0 && textCount >= 3) {
      return 0;
    }
  }
  return bestIndex;
}

self.onmessage = (event: MessageEvent<WorkerParseRequest>) => {
  const startTime = performance.now();
  try {
    const { fileName, fileType, buffer } = event.data;

    self.postMessage({
      type: 'progress',
      percent: 8,
      message: `Lendo estrutura de ${fileName}...`,
    } satisfies WorkerResponseMessage);

    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      raw: true,
      dense: false,
    });

    const sheetNames = workbook.SheetNames;
    if (!sheetNames || sheetNames.length === 0) {
      self.postMessage({
        type: 'error',
        message: `Nenhuma aba encontrada no arquivo "${fileName}".`,
      } satisfies WorkerResponseMessage);
      return;
    }

    const parsedSheets: ParsedSheetPayload[] = [];
    const totalSheets = sheetNames.length;

    for (let sIdx = 0; sIdx < totalSheets; sIdx++) {
      const sheetName = sheetNames[sIdx];
      const baseProgress = 12 + Math.round((sIdx / totalSheets) * 78);

      self.postMessage({
        type: 'progress',
        percent: baseProgress,
        sheetName,
        message: `Processando aba "${sheetName}" (${sIdx + 1}/${totalSheets})...`,
      } satisfies WorkerResponseMessage);

      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet) {
        parsedSheets.push({
          stats: {
            sheetName,
            totalRowsInExcel: 0,
            headerRowNumber: 1,
            dataRowCount: 0,
            processedRows: 0,
            rejectedRows: 0,
            rejectionReasons: [],
            columnCount: 0,
            headers: [],
            emptyCells: 0,
            duplicateKeyCount: 0,
            missingKeyCount: 0,
            unmappedColumns: [],
            autoMapping: {},
            hasPrimaryKeyColumn: false,
            processingPercent: 100,
          },
          headers: [],
          rows: [],
        });
        continue;
      }

      // Extract 100% of rows & columns as matrix (header: 1 never drops or deduplicates headers)
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        defval: null,
        blankrows: true,
        raw: true,
      });

      if (matrix.length === 0) {
        parsedSheets.push({
          stats: {
            sheetName,
            totalRowsInExcel: 0,
            headerRowNumber: 1,
            dataRowCount: 0,
            processedRows: 0,
            rejectedRows: 0,
            rejectionReasons: [],
            columnCount: 0,
            headers: [],
            emptyCells: 0,
            duplicateKeyCount: 0,
            missingKeyCount: 0,
            unmappedColumns: [],
            autoMapping: {},
            hasPrimaryKeyColumn: false,
            processingPercent: 100,
          },
          headers: [],
          rows: [],
        });
        continue;
      }

      // Determine widest row so no trailing columns are ever discarded
      let maxCols = 0;
      for (let r = 0; r < matrix.length; r++) {
        const len = matrix[r]?.length ?? 0;
        if (len > maxCols) maxCols = len;
      }

      const headerIdx = fileType === 'csv' ? 0 : findHeaderRowIndex(matrix);
      const headers = makeUniqueHeaders(matrix[headerIdx] || [], maxCols);
      const autoMapping = autoMapColumns(headers);
      const mappedHeaderSet = new Set(Object.values(autoMapping).filter(Boolean));
      const unmappedColumns = headers.filter((h) => !mappedHeaderSet.has(h));
      const primaryKeyHeader = autoMapping.codigoImovel;

      const rows: RawRowRecord[] = [];
      const rejectionReasons: Array<{ rowNumber: number; reason: string }> = [];
      const seenKeys = new Map<string, number>();
      let emptyCells = 0;
      let missingKeyCount = 0;

      const dataStartIdx = headerIdx + 1;
      const totalDataRows = Math.max(0, matrix.length - dataStartIdx);

      for (let r = dataStartIdx; r < matrix.length; r++) {
        const rawRow = matrix[r] || [];
        const excelRowNumber = r + 1;

        let hasAnyContent = false;
        const values: Record<string, string | number | boolean | null> = {};

        for (let c = 0; c < headers.length; c++) {
          const val = cellToPreservedValue(rawRow[c]);
          values[headers[c]] = val;
          if (val !== null && val !== '') {
            hasAnyContent = true;
          }
        }

        if (!hasAnyContent) {
          rejectionReasons.push({
            rowNumber: excelRowNumber,
            reason: 'Linha completamente vazia na planilha original',
          });
          continue;
        }

        // Count empty cells strictly on populated data rows
        for (let c = 0; c < headers.length; c++) {
          const val = values[headers[c]];
          if (val === null || val === '') {
            emptyCells++;
          }
        }

        if (primaryKeyHeader) {
          const keyVal = values[primaryKeyHeader];
          const keyStr = keyVal !== null && keyVal !== undefined ? String(keyVal).trim().toUpperCase() : '';
          if (!keyStr) {
            missingKeyCount++;
          } else {
            seenKeys.set(keyStr, (seenKeys.get(keyStr) ?? 0) + 1);
          }
        } else {
          missingKeyCount++;
        }

        rows.push({
          rowNumber: excelRowNumber,
          values,
        });

        // Periodic progress updates for very large sheets
        if (totalDataRows > 5000 && (r - dataStartIdx) % 5000 === 0) {
          const sheetProgress = Math.round(((r - dataStartIdx) / totalDataRows) * (75 / totalSheets));
          self.postMessage({
            type: 'progress',
            percent: Math.min(92, baseProgress + sheetProgress),
            sheetName,
            message: `Lendo "${sheetName}": ${rows.length.toLocaleString('pt-BR')} linhas processadas...`,
          } satisfies WorkerResponseMessage);
        }
      }

      let duplicateKeyCount = 0;
      for (const count of seenKeys.values()) {
        if (count > 1) {
          duplicateKeyCount += count - 1;
        }
      }

      const processedRows = rows.length;
      const rejectedRows = rejectionReasons.length;
      const totalAccounted = processedRows + rejectedRows;
      const processingPercent =
        totalDataRows === 0 ? 100 : Math.min(100, (totalAccounted / totalDataRows) * 100);

      parsedSheets.push({
        stats: {
          sheetName,
          totalRowsInExcel: totalDataRows,
          headerRowNumber: headerIdx + 1,
          dataRowCount: totalDataRows,
          processedRows,
          rejectedRows,
          rejectionReasons: rejectionReasons.slice(0, 500), // Cap preview list only; count stays exact
          columnCount: headers.length,
          headers,
          emptyCells,
          duplicateKeyCount,
          missingKeyCount,
          unmappedColumns,
          autoMapping,
          hasPrimaryKeyColumn: Boolean(primaryKeyHeader),
          processingPercent,
        },
        headers,
        rows,
      });
    }

    const durationMs = Math.round(performance.now() - startTime);

    self.postMessage({
      type: 'complete',
      durationMs,
      sheets: parsedSheets,
    } satisfies WorkerResponseMessage);
  } catch (err) {
    self.postMessage({
      type: 'error',
      message:
        err instanceof Error
          ? `Falha ao ler arquivo: ${err.message}`
          : 'Erro desconhecido ao processar a planilha.',
    } satisfies WorkerResponseMessage);
  }
};
