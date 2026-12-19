import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { FilterBar } from '../shared/FilterBar';
import { downloadCsv, formatNumber } from '../../utils/formatters';

type ViewLayer = 'tratada' | 'bruta';

export function PropertiesModule() {
  const { batches, activeBatch, filteredRecords, openRecordDrawer } = useTerritory();
  const [layer, setLayer] = useState<ViewLayer>('tratada');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const rawHeaders = useMemo(() => {
    const headerSet = new Set<string>();
    const sampleLimit = Math.min(filteredRecords.length, 200);
    for (let i = 0; i < sampleLimit; i++) {
      for (const k of Object.keys(filteredRecords[i].rawValues)) {
        headerSet.add(k);
      }
    }
    return Array.from(headerSet);
  }, [filteredRecords]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  if (batches.length === 0 || !activeBatch) {
    return <EmptyDataState />;
  }

  const handleExportCurrent = () => {
    const rows =
      layer === 'bruta'
        ? filteredRecords.map((r) => ({
            __ARQUIVO: r.sourceFileName,
            __ABA: r.sheetName,
            __LINHA: r.rawRowNumber,
            ...r.rawValues,
          }))
        : filteredRecords.map((r) => ({
            COD_IMOVEL: r.codigoImovel,
            ENDERECO: r.enderecoCompleto,
            BAIRRO: r.bairro,
            CIDADE: r.cidade,
            UF: r.uf,
            CEP: r.cep,
            EXECUTIVO: r.executivo,
            COORDENADOR: r.coordenador,
            CARTEIRA: r.carteira,
            REGIONAL: r.regional,
            STATUS: r.status,
            LATITUDE: r.latitude ?? '',
            LONGITUDE: r.longitude ?? '',
            DIVERGENCIA: r.divergenceReasons.join('; '),
            ARQUIVO: r.sourceFileName,
            ABA: r.sheetName,
            LINHA: r.rawRowNumber,
          }));
    downloadCsv(rows, `imoveis_${activeBatch.periodKey}_${layer}.csv`);
  };

  return (
    <div className="space-y-4">
      <FilterBar resultCount={filteredRecords.length} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E5E7EB]/60 p-1">
          <button
            onClick={() => {
              setLayer('tratada');
              setPage(1);
            }}
            className={`rounded-md px-3.5 py-1.5 text-[12px] font-medium cursor-pointer ${
              layer === 'tratada'
                ? 'bg-white text-[#202124] shadow-xs'
                : 'text-[#6B7280] hover:text-[#202124]'
            }`}
          >
            Camada tratada
          </button>
          <button
            onClick={() => {
              setLayer('bruta');
              setPage(1);
            }}
            className={`rounded-md px-3.5 py-1.5 text-[12px] font-medium cursor-pointer ${
              layer === 'bruta'
                ? 'bg-white text-[#202124] shadow-xs'
                : 'text-[#6B7280] hover:text-[#202124]'
            }`}
          >
            Camada bruta ({rawHeaders.length} colunas)
          </button>
        </div>

        <button
          onClick={handleExportCurrent}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV filtrado
        </button>
      </div>

      {/* Data Grid */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          {layer === 'tratada' ? (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Código</th>
                  <th className="px-4 py-2.5 font-medium">Endereço</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Cidade / UF</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Executivo</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Coordenador</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Carteira</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Origem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {pageRecords.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openRecordDrawer(r)}
                    className="hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                      {r.codigoImovel || <span className="text-[#B45309]">(sem código)</span>}
                    </td>
                    <td className="px-4 py-2.5 text-[#374151] max-w-[260px] truncate">
                      {r.enderecoCompleto || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                      {[r.cidade, r.uf].filter(Boolean).join(' - ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {r.isUnassigned ? (
                        <span className="text-[#B45309]">Sem responsável</span>
                      ) : (
                        <span className="text-[#202124]">{r.executivo}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                      {r.coordenador || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-[#374151] whitespace-nowrap">
                      {r.carteira || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                      {r.hasDivergence ? (
                        <span className="text-[#B45309]">Divergência</span>
                      ) : r.isVacant ? (
                        <span className="text-[#B45309]">Vago</span>
                      ) : (
                        r.status || 'Ativo'
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
                      {r.sheetName} · L{r.rawRowNumber}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="px-3 py-2.5 font-mono font-medium whitespace-nowrap">Aba / Linha</th>
                  {rawHeaders.map((h) => (
                    <th key={h} className="px-3 py-2.5 font-mono font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {pageRecords.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openRecordDrawer(r)}
                    className="hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <td className="px-3 py-2 font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
                      {r.sheetName} · L{r.rawRowNumber}
                    </td>
                    {rawHeaders.map((h) => {
                      const val = r.rawValues[h];
                      return (
                        <td
                          key={h}
                          className="px-3 py-2 text-[#202124] whitespace-nowrap max-w-[240px] truncate"
                        >
                          {val === null || val === '' ? (
                            <span className="text-[#D1D5DB]">—</span>
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[12px] text-[#6B7280]">
          <div className="flex items-center gap-2 tabular-nums">
            <span>
              Página <strong className="text-[#202124]">{safePage}</strong> de{' '}
              <strong className="text-[#202124]">{formatNumber(totalPages)}</strong> ·{' '}
              {formatNumber(filteredRecords.length)} registros
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Registros por página"
              className="ml-2 h-7 rounded border border-[#E5E7EB] bg-white px-1.5 text-[12px] text-[#202124]"
            >
              <option value={50}>50 / pág.</option>
              <option value={100}>100 / pág.</option>
              <option value={250}>250 / pág.</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 text-[#202124] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 text-[#202124] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Próxima
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
