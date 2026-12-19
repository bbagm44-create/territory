import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { GeocacheEntry, ImportBatch, RawRowRecord, RawSheetChunk } from '../types/territory';

const DB_NAME = 'claro-territory-intelligence-db';
const DB_VERSION = 1;
const CHUNK_SIZE = 2000;

interface TerritoryDBSchema extends DBSchema {
  batches: {
    key: string;
    value: ImportBatch;
    indexes: { 'by-period': string };
  };
  rawChunks: {
    key: string;
    value: RawSheetChunk;
    indexes: { 'by-batch': string };
  };
  geocache: {
    key: string;
    value: GeocacheEntry;
  };
}

let dbPromise: Promise<IDBPDatabase<TerritoryDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<TerritoryDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TerritoryDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('batches')) {
          const store = db.createObjectStore('batches', { keyPath: 'id' });
          store.createIndex('by-period', 'periodKey');
        }
        if (!db.objectStoreNames.contains('rawChunks')) {
          const store = db.createObjectStore('rawChunks', { keyPath: 'id' });
          store.createIndex('by-batch', 'batchId');
        }
        if (!db.objectStoreNames.contains('geocache')) {
          db.createObjectStore('geocache', { keyPath: 'canonicalAddress' });
        }
      },
    });
  }
  return dbPromise;
}

export async function loadAllBatches(): Promise<ImportBatch[]> {
  const db = await getDb();
  const list = await db.getAll('batches');
  return list.sort((a, b) => {
    if (a.periodKey !== b.periodKey) return a.periodKey.localeCompare(b.periodKey);
    return a.uploadedAt.localeCompare(b.uploadedAt);
  });
}

export async function saveBatchWithRawSheets(
  batch: ImportBatch,
  sheets: Array<{ sheetName: string; headers: string[]; rows: RawRowRecord[] }>
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['batches', 'rawChunks'], 'readwrite');
  await tx.objectStore('batches').put(batch);

  const chunkStore = tx.objectStore('rawChunks');
  for (const sheet of sheets) {
    if (sheet.rows.length === 0) continue;
    let chunkIndex = 0;
    for (let i = 0; i < sheet.rows.length; i += CHUNK_SIZE) {
      const slice = sheet.rows.slice(i, i + CHUNK_SIZE);
      const chunk: RawSheetChunk = {
        id: `${batch.id}::${sheet.sheetName}::${chunkIndex}`,
        batchId: batch.id,
        sheetName: sheet.sheetName,
        chunkIndex,
        headers: sheet.headers,
        rows: slice,
      };
      await chunkStore.put(chunk);
      chunkIndex++;
    }
  }
  await tx.done;
}

export async function updateBatchMetadata(batch: ImportBatch): Promise<void> {
  const db = await getDb();
  await db.put('batches', batch);
}

export async function loadRawRowsForBatch(
  batchId: string
): Promise<Record<string, { headers: string[]; rows: RawRowRecord[] }>> {
  const db = await getDb();
  const chunks = await db.getAllFromIndex('rawChunks', 'by-batch', batchId);
  chunks.sort((a, b) => {
    if (a.sheetName !== b.sheetName) return a.sheetName.localeCompare(b.sheetName);
    return a.chunkIndex - b.chunkIndex;
  });

  const result: Record<string, { headers: string[]; rows: RawRowRecord[] }> = {};
  for (const chunk of chunks) {
    if (!result[chunk.sheetName]) {
      result[chunk.sheetName] = { headers: chunk.headers, rows: [] };
    }
    for (const r of chunk.rows) {
      result[chunk.sheetName].rows.push(r);
    }
  }
  return result;
}

export async function deleteBatchAndRawRows(batchId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['batches', 'rawChunks'], 'readwrite');
  await tx.objectStore('batches').delete(batchId);
  const keys = await tx.objectStore('rawChunks').index('by-batch').getAllKeys(batchId);
  for (const key of keys) {
    await tx.objectStore('rawChunks').delete(key);
  }
  await tx.done;
}

export async function loadGeocacheMap(): Promise<Map<string, GeocacheEntry>> {
  const db = await getDb();
  const all = await db.getAll('geocache');
  const map = new Map<string, GeocacheEntry>();
  for (const entry of all) {
    map.set(entry.canonicalAddress, entry);
  }
  return map;
}

export async function saveGeocacheEntry(entry: GeocacheEntry): Promise<void> {
  const db = await getDb();
  await db.put('geocache', entry);
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['batches', 'rawChunks'], 'readwrite');
  await tx.objectStore('batches').clear();
  await tx.objectStore('rawChunks').clear();
  await tx.done;
}
