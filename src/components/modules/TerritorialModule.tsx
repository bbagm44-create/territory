import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { FilterBar } from '../shared/FilterBar';
import { formatNumber, formatPercent } from '../../utils/formatters';

type GroupDimension = 'cidade' | 'uf' | 'bairro' | 'regional';

export function TerritorialModule() {
  const { batches, filteredRecords, setFilters, setActiveModule } = useTerritory();
  const [dimension, setDimension] = useState<GroupDimension>('cidade');

  const aggregated = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        total: number;
        uniqueCodes: Set<string>;
        uniqueAddresses: Set<string>;
        executivos: Set<string>;
        carteiras: Set<string>;
        vagos: number;
        semResponsavel: number;
        comCoordenadas: number;
        divergencias: number;
      }
    >();

    for (const r of filteredRecords) {
      let key = 'Não informado';
      if (dimension === 'cidade') {
        key = r.cidade ? (r.uf ? `${r.cidade} (${r.uf})` : r.cidade) : 'Não informado';
      } else if (dimension === 'uf') {
        key = r.uf || 'Não informado';
      } else if (dimension === 'bairro') {
        key = r.bairro ? (r.cidade ? `${r.bairro} · ${r.cidade}` : r.bairro) : 'Não informado';
      } else if (dimension === 'regional') {
        key = r.regional || 'Não informado';
      }

      if (!map.has(key)) {
        map.set(key, {
          name: key,
          total: 0,
          uniqueCodes: new Set(),
          uniqueAddresses: new Set(),
          executivos: new Set(),
          carteiras: new Set(),
          vagos: 0,
          semResponsavel: 0,
          comCoordenadas: 0,
          divergencias: 0,
        });
      }
      const bucket = map.get(key)!;
      bucket.total++;
      if (r.codigoKey) bucket.uniqueCodes.add(r.codigoKey);
      if (r.canonicalAddress) bucket.uniqueAddresses.add(r.canonicalAddress);
      if (r.executivo && !r.isUnassigned) bucket.executivos.add(r.executivo);
      if (r.carteira) bucket.carteiras.add(r.carteira);
      if (r.isVacant) bucket.vagos++;
      if (r.isUnassigned) bucket.semResponsavel++;
      if (r.hasCoordinates) bucket.comCoordenadas++;
      if (r.hasDivergence) bucket.divergencias++;
    }

    return Array.from(map.values())
      .map((b) => ({
        name: b.name,
        total: b.total,
        imoveisUnicos: b.uniqueCodes.size,
        enderecosUnicos: b.uniqueAddresses.size,
        executivos: b.executivos.size,
        carteiras: b.carteiras.size,
        vagos: b.vagos,
        semResponsavel: b.semResponsavel,
        comCoordenadas: b.comCoordenadas,
        divergencias: b.divergencias,
        taxaVacancia: b.total > 0 ? (b.vagos / b.total) * 100 : 0,
        coberturaGeo: b.total > 0 ? (b.comCoordenadas / b.total) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredRecords, dimension]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  const totalCount = filteredRecords.length;
  const chartRows = aggregated.slice(0, 12);

  return (
    <div className="space-y-6">
      <FilterBar showRegionalFilter resultCount={filteredRecords.length} />

      {/* Dimension switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E5E7EB]/60 p-1">
          {(
            [
              { id: 'cidade', label: 'Por Cidade' },
              { id: 'uf', label: 'Por UF' },
              { id: 'bairro', label: 'Por Bairro' },
              { id: 'regional', label: 'Por Regional' },
            ] as Array<{ id: GroupDimension; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setDimension(tab.id)}
              className={`rounded-md px-3.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dimension === tab.id
                  ? 'bg-white text-[#202124] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#202124]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-[12px] text-[#6B7280] tabular-nums">
          {formatNumber(aggregated.length)} agrupamentos identificados
        </div>
      </div>

      {/* Territorial concentration chart */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-[15px] font-semibold text-[#202124]">
          Concentração territorial ({dimension === 'uf' ? 'UF' : dimension === 'cidade' ? 'Top 12 Cidades' : dimension === 'bairro' ? 'Top 12 Bairros' : 'Regionais'})
        </h2>
        <p className="mt-0.5 text-[12px] text-[#6B7280]">
          Comparação entre volume total de registros e registros sem responsável
        </p>
        <div className="mt-4 h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 32 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#202124' }}
                angle={-25}
                textAnchor="end"
                height={60}
              />
              <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
              <Tooltip
                formatter={(val: unknown, name: unknown) => [
                  formatNumber(Number(val)),
                  name === 'total' ? 'Total de registros' : 'Sem responsável',
                ]}
                contentStyle={{
                  borderRadius: 6,
                  border: '1px solid #E5E7EB',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="total" name="total" fill="#202124" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar
                dataKey="semResponsavel"
                name="semResponsavel"
                fill="#E60000"
                radius={[3, 3, 0, 0]}
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Territorial detailed table */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[12px] text-[#6B7280]">
              <tr>
                <th className="px-4 py-3 font-medium">Território</th>
                <th className="px-4 py-3 font-medium text-right">Registros</th>
                <th className="px-4 py-3 font-medium text-right">Participação</th>
                <th className="px-4 py-3 font-medium text-right">Imóveis únicos</th>
                <th className="px-4 py-3 font-medium text-right">Endereços</th>
                <th className="px-4 py-3 font-medium text-right">Executivos</th>
                <th className="px-4 py-3 font-medium text-right">Vagos</th>
                <th className="px-4 py-3 font-medium text-right">Sem resp.</th>
                <th className="px-4 py-3 font-medium text-right">Com coords.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {aggregated.slice(0, 150).map((row) => {
                const share = totalCount > 0 ? (row.total / totalCount) * 100 : 0;
                return (
                  <tr
                    key={row.name}
                    onClick={() => {
                      if (dimension === 'cidade' && row.name !== 'Não informado') {
                        const cleanCity = row.name.replace(/\s+\([A-Z]{2}\)$/, '');
                        setFilters((f) => ({ ...f, cidade: cleanCity }));
                        setActiveModule('imoveis');
                      } else if (dimension === 'uf' && row.name !== 'Não informado') {
                        setFilters((f) => ({ ...f, uf: row.name }));
                        setActiveModule('imoveis');
                      }
                    }}
                    className={`hover:bg-[#F9FAFB] ${
                      (dimension === 'cidade' || dimension === 'uf') && row.name !== 'Não informado'
                        ? 'cursor-pointer'
                        : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium text-[#202124]">{row.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#202124]">
                      {formatNumber(row.total)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#6B7280]">
                      {formatPercent(share)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#374151]">
                      {formatNumber(row.imoveisUnicos)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#374151]">
                      {formatNumber(row.enderecosUnicos)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#374151]">
                      {formatNumber(row.executivos)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#B45309]">
                      {formatNumber(row.vagos)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#E60000]">
                      {formatNumber(row.semResponsavel)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#6B7280]">
                      {formatNumber(row.comCoordenadas)} ({formatPercent(row.coberturaGeo, 0)})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
