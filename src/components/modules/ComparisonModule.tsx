import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Search, Upload } from 'lucide-react';
import { MovementType } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { downloadXlsx, formatNumber } from '../../utils/formatters';

type TabFilter = 'todos' | MovementType;

export function ComparisonModule() {
  const {
    batches,
    baseBatchId,
    targetBatchId,
    setComparisonBatches,
    comparison,
    openRecordDrawer,
    setActiveModule,
  } = useTerritory();

  const [activeTab, setActiveTab] = useState<TabFilter>('transferido');
  const [search, setSearch] = useState('');

  const filteredItems = useMemo(() => {
    if (!comparison) return [];
    const q = search.trim().toLowerCase();
    return comparison.items.filter((item) => {
      if (activeTab !== 'todos' && !item.categories.includes(activeTab)) {
        return false;
      }
      if (q) {
        const hay = `${item.codigoImovel} ${item.enderecoCompleto} ${item.cidade} ${item.executivoAntes} ${item.executivoDepois} ${item.carteiraAntes} ${item.carteiraDepois}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [comparison, activeTab, search]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  if (batches.length < 2) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#E5E7EB] bg-white p-10 text-center">
        <h2 className="text-[18px] font-semibold text-[#202124]">
          Importe uma segunda base mensal para comparar
        </h2>
        <p className="mt-2 text-[14px] text-[#6B7280]">
          Atualmente existe apenas 1 base carregada ({batches[0].periodLabel} · {batches[0].fileName}). Envie o arquivo do mês seguinte (ex.: novembro.xlsx) para cruzar COD_IMOVEL / CD_IMOVEL e identificar movimentações comprovadas.
        </p>
        <button
          onClick={() => setActiveModule('importacao')}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-[#E60000] px-5 text-[14px] font-medium text-white hover:bg-[#B80000] cursor-pointer"
        >
          <Upload className="h-4 w-4" />
          Importar nova base mensal
        </button>
      </div>
    );
  }

  const counts = comparison?.counts;
  const chartData = counts
    ? [
        { name: 'Mantidos', value: counts.mantidos, color: '#374151' },
        { name: 'Transferidos', value: counts.transferidos, color: '#E60000' },
        { name: 'Mud. Executivo', value: counts.mudancaExecutivo, color: '#DC2626' },
        { name: 'Mud. Carteira', value: counts.mudancaCarteira, color: '#202124' },
        { name: 'Novos', value: counts.novos, color: '#16A34A' },
        { name: 'Removidos', value: counts.removidos, color: '#9CA3AF' },
        { name: 'Vagos', value: counts.vagos, color: '#D97706' },
        { name: 'Divergentes', value: counts.divergentes, color: '#B91C1C' },
      ]
    : [];

  const handleExport = () => {
    if (!comparison) return;
    downloadXlsx(
      [
        {
          name: 'Comparativo',
          rows: filteredItems.map((i) => ({
            Codigo: i.codigoImovel,
            Classificacao: i.classification,
            Categorias: i.categories.join(', '),
            Endereco: i.enderecoCompleto,
            Cidade: i.cidade,
            UF: i.uf,
            ExecutivoAntes: i.executivoAntes,
            ExecutivoDepois: i.executivoDepois,
            CarteiraAntes: i.carteiraAntes,
            CarteiraDepois: i.carteiraDepois,
            CoordenadorAntes: i.coordenadorAntes,
            CoordenadorDepois: i.coordenadorDepois,
            StatusAntes: i.statusAntes,
            StatusDepois: i.statusDepois,
            Divergencias: i.divergenceNotes.join(' | '),
          })),
        },
      ],
      `comparativo_${comparison.basePeriodLabel.replace(/\W+/g, '_')}_vs_${comparison.targetPeriodLabel.replace(/\W+/g, '_')}.xlsx`
    );
  };

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Período base (anterior)
              </label>
              <select
                value={baseBatchId ?? ''}
                onChange={(e) => setComparisonBatches(e.target.value, targetBatchId ?? batches[batches.length - 1].id)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.periodLabel} ({b.fileName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Período comparado (atual)
              </label>
              <select
                value={targetBatchId ?? ''}
                onChange={(e) => setComparisonBatches(baseBatchId ?? batches[0].id, e.target.value)}
                className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.periodLabel} ({b.fileName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleExport}
            disabled={!comparison}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar comparativo (.xlsx)
          </button>
        </div>

        {baseBatchId === targetBatchId && (
          <p className="mt-3 text-[12px] text-[#B45309]">
            Selecione dois períodos diferentes para executar o cruzamento.
          </p>
        )}
      </div>

      {comparison && counts && (
        <>
          {/* Reconciliation KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { key: 'mantido' as TabFilter, label: 'Mantidos', value: counts.mantidos, color: 'text-[#202124]' },
              { key: 'transferido' as TabFilter, label: 'Transferidos', value: counts.transferidos, color: 'text-[#E60000]' },
              { key: 'mudanca_executivo' as TabFilter, label: 'Mud. Executivo', value: counts.mudancaExecutivo, color: 'text-[#E60000]' },
              { key: 'mudanca_carteira' as TabFilter, label: 'Mud. Carteira', value: counts.mudancaCarteira, color: 'text-[#202124]' },
              { key: 'novo' as TabFilter, label: 'Novos', value: counts.novos, color: 'text-[#15803D]' },
              { key: 'removido' as TabFilter, label: 'Removidos', value: counts.removidos, color: 'text-[#6B7280]' },
              { key: 'vago' as TabFilter, label: 'Vagos', value: counts.vagos, color: 'text-[#B45309]' },
              { key: 'divergente' as TabFilter, label: 'Divergentes', value: counts.divergentes, color: 'text-[#B91C1C]' },
            ].map((card) => (
              <button
                key={card.key}
                onClick={() => setActiveTab(card.key)}
                className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  activeTab === card.key
                    ? 'border-[#E60000] bg-[#FEF2F2]/40'
                    : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
                }`}
              >
                <div className="text-[11px] font-medium text-[#6B7280] truncate">{card.label}</div>
                <div className={`mt-1 font-mono text-[20px] font-semibold tabular-nums ${card.color}`}>
                  {formatNumber(card.value)}
                </div>
              </button>
            ))}
          </div>

          {(counts.semChaveBase > 0 || counts.semChaveTarget > 0) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
              Registros sem COD_IMOVEL / CD_IMOVEL não foram cruzados para evitar movimentações não comprovadas:{' '}
              <strong className="font-mono">{formatNumber(counts.semChaveBase)}</strong> em {comparison.basePeriodLabel} e{' '}
              <strong className="font-mono">{formatNumber(counts.semChaveTarget)}</strong> em {comparison.targetPeriodLabel}.
            </div>
          )}

          {/* Chart */}
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
            <h2 className="text-[15px] font-semibold text-[#202124]">
              Resumo de reconciliação ({comparison.basePeriodLabel} → {comparison.targetPeriodLabel})
            </h2>
            <div className="mt-4 h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#202124' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatNumber(Number(val)), 'Imóveis']}
                    contentStyle={{
                      borderRadius: 6,
                      border: '1px solid #E5E7EB',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={42}>
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Filter & Diff Table */}
          <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'transferido', label: 'Transferidos' },
                    { id: 'mudanca_executivo', label: 'Mud. Executivo' },
                    { id: 'mudanca_carteira', label: 'Mud. Carteira' },
                    { id: 'novo', label: 'Novos' },
                    { id: 'removido', label: 'Removidos' },
                    { id: 'vago', label: 'Vagos' },
                    { id: 'divergente', label: 'Divergentes' },
                    { id: 'mantido', label: 'Mantidos' },
                  ] as Array<{ id: TabFilter; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`rounded-md px-2.5 py-1 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                      activeTab === t.id
                        ? 'bg-[#202124] text-white'
                        : 'text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#202124]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar código ou executivo..."
                  className="h-8 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-8 pr-2.5 text-[12px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Código</th>
                    <th className="px-4 py-2.5 font-medium whitespace-nowrap">Classificação</th>
                    <th className="px-4 py-2.5 font-medium">Executivo (Antes → Depois)</th>
                    <th className="px-4 py-2.5 font-medium">Carteira (Antes → Depois)</th>
                    <th className="px-4 py-2.5 font-medium">Endereço / Cidade</th>
                    <th className="px-4 py-2.5 font-medium">Divergências</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {filteredItems.slice(0, 200).map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        const ref = item.targetRecord || item.baseRecord;
                        if (ref) openRecordDrawer(ref);
                      }}
                      className="hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                        {item.codigoImovel}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={
                            item.classification === 'transferido'
                              ? 'font-medium text-[#E60000]'
                              : item.classification === 'novo'
                              ? 'font-medium text-[#15803D]'
                              : item.classification === 'removido'
                              ? 'text-[#6B7280]'
                              : 'text-[#374151]'
                          }
                        >
                          {item.classification === 'mantido'
                            ? 'Mantido'
                            : item.classification === 'transferido'
                            ? 'Transferido'
                            : item.classification === 'novo'
                            ? 'Novo'
                            : 'Removido'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[#374151]">
                        {item.executivoAntes || '—'} <span className="text-[#9CA3AF]">→</span>{' '}
                        <strong className="font-medium text-[#202124]">
                          {item.executivoDepois || '—'}
                        </strong>
                      </td>
                      <td className="px-4 py-2.5 text-[#6B7280]">
                        {item.carteiraAntes || '—'} <span className="text-[#9CA3AF]">→</span>{' '}
                        <span className="text-[#202124]">{item.carteiraDepois || '—'}</span>
                      </td>
                      <td className="px-4 py-2.5 text-[#6B7280] max-w-[220px] truncate">
                        {item.enderecoCompleto || item.cidade || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-[#B45309] max-w-[220px] truncate">
                        {item.divergenceNotes[0] || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredItems.length > 200 && (
              <div className="border-t border-[#E5E7EB] px-4 py-2.5 text-[12px] text-[#6B7280]">
                Exibindo 200 de {formatNumber(filteredItems.length)} itens. Use o botão de exportação para baixar todos os registros.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
