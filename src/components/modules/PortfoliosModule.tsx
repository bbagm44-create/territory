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
import { Search } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { formatNumber } from '../../utils/formatters';

export function PortfoliosModule() {
  const {
    batches,
    portfolioSummaries,
    comparison,
    setFilters,
    setActiveModule,
  } = useTerritory();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return portfolioSummaries;
    return portfolioSummaries.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.executivos.some((e) => e.toLowerCase().includes(q)) ||
        p.coordenadores.some((c) => c.toLowerCase().includes(q)) ||
        p.cidades.some((c) => c.toLowerCase().includes(q))
    );
  }, [portfolioSummaries, search]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  const chartData = filtered.slice(0, 12).map((p) => ({
    name: p.name.length > 22 ? `${p.name.slice(0, 22)}…` : p.name,
    imoveis: p.totalImoveis,
    vagos: p.vagos,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar carteira, executivo ou cidade..."
            className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white pl-9 pr-3 text-[13px] text-[#202124] focus:border-[#E60000] focus:outline-none"
          />
        </div>
        <div className="text-[12px] text-[#6B7280] tabular-nums">
          {formatNumber(filtered.length)}{' '}
          {filtered.length === 1 ? 'carteira identificada' : 'carteiras identificadas'}
        </div>
      </div>

      {/* Portfolio Volume Chart */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-[15px] font-semibold text-[#202124]">
          Volume por carteira comercial
        </h2>
        <p className="mt-0.5 text-[12px] text-[#6B7280]">
          Distribuição de imóveis totais e imóveis vagos entre as carteiras identificadas
        </p>
        <div className="mt-4 h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#202124' }}
                angle={-20}
                textAnchor="end"
                height={56}
              />
              <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
              <Tooltip
                formatter={(val: unknown, name: unknown) => [
                  formatNumber(Number(val)),
                  name === 'imoveis' ? 'Imóveis' : 'Vagos',
                ]}
                contentStyle={{
                  borderRadius: 6,
                  border: '1px solid #E5E7EB',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="imoveis" fill="#E60000" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar dataKey="vagos" fill="#202124" radius={[3, 3, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Portfolio Table */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[12px] text-[#6B7280]">
              <tr>
                <th className="px-4 py-3 font-medium">Carteira</th>
                <th className="px-4 py-3 font-medium text-right">Registros</th>
                <th className="px-4 py-3 font-medium text-right">Imóveis únicos</th>
                <th className="px-4 py-3 font-medium text-right">Endereços</th>
                <th className="px-4 py-3 font-medium text-right">Executivos</th>
                <th className="px-4 py-3 font-medium text-right">Cidades</th>
                <th className="px-4 py-3 font-medium text-right">Vagos</th>
                <th className="px-4 py-3 font-medium text-right">Diverg.</th>
                {comparison && (
                  <>
                    <th className="px-4 py-3 font-medium text-right">Recebidos</th>
                    <th className="px-4 py-3 font-medium text-right">Transferidos</th>
                    <th className="px-4 py-3 font-medium text-right">Novos</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filtered.map((p) => (
                <tr
                  key={p.name}
                  onClick={() => {
                    if (p.name !== 'Sem carteira') {
                      setFilters((f) => ({ ...f, carteira: p.name }));
                      setActiveModule('imoveis');
                    }
                  }}
                  className={`hover:bg-[#F9FAFB] ${p.name !== 'Sem carteira' ? 'cursor-pointer' : ''}`}
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#202124]">{p.name}</div>
                    {p.coordenadores.length > 0 && (
                      <div className="text-[11px] text-[#6B7280] truncate max-w-[260px]">
                        Coord.: {p.coordenadores.slice(0, 3).join(', ')}
                        {p.coordenadores.length > 3 ? ` +${p.coordenadores.length - 3}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#202124]">
                    {formatNumber(p.totalImoveis)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {formatNumber(p.imoveisUnicos)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {formatNumber(p.enderecosUnicos)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {formatNumber(p.executivos.length)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {formatNumber(p.cidades.length)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#B45309]">
                    {formatNumber(p.vagos)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6B7280]">
                    {formatNumber(p.divergencias)}
                  </td>
                  {comparison && (
                    <>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15803D]">
                        +{formatNumber(p.recebidos)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#E60000]">
                        -{formatNumber(p.transferidos)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#202124]">
                        {formatNumber(p.novos)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
