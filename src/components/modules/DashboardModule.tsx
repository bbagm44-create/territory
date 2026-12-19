import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, GitCompareArrows } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { FilterBar } from '../shared/FilterBar';
import { formatNumber, formatPercent } from '../../utils/formatters';

const CHART_COLORS = ['#E60000', '#202124', '#52525B', '#9CA3AF', '#DC2626', '#4B5563', '#D1D5DB', '#7F1D1D'];

export function DashboardModule() {
  const {
    batches,
    activeBatch,
    filteredRecords,
    kpis,
    comparison,
    setActiveModule,
    openExecutiveProfile,
    openRecordDrawer,
    setFilters,
  } = useTerritory();

  const cityData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) {
      const label = r.cidade ? (r.uf ? `${r.cidade} (${r.uf})` : r.cidade) : 'Não informado';
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [filteredRecords]);

  const portfolioData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) {
      const label = r.carteira || 'Sem carteira';
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [filteredRecords]);

  const execData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredRecords) {
      const label = r.isUnassigned ? 'Sem responsável' : r.executivo;
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [filteredRecords]);

  const movementData = useMemo(() => {
    if (!comparison) return [];
    return [
      { name: 'Mantidos', value: comparison.counts.mantidos, color: '#374151' },
      { name: 'Transferidos', value: comparison.counts.transferidos, color: '#E60000' },
      { name: 'Novos', value: comparison.counts.novos, color: '#16A34A' },
      { name: 'Removidos', value: comparison.counts.removidos, color: '#9CA3AF' },
      { name: 'Vagos', value: comparison.counts.vagos, color: '#D97706' },
      { name: 'Divergentes', value: comparison.counts.divergentes, color: '#B91C1C' },
    ];
  }, [comparison]);

  const recentMovements = useMemo(() => {
    if (!comparison) return [];
    return comparison.items
      .filter((i) => i.classification !== 'mantido')
      .slice(0, 8);
  }, [comparison]);

  const sampleDivergences = useMemo(
    () => filteredRecords.filter((r) => r.hasDivergence || r.isUnassigned).slice(0, 8),
    [filteredRecords]
  );

  if (batches.length === 0 || !activeBatch) {
    return <EmptyDataState />;
  }

  const kpiCards = [
    {
      label: 'Total de registros',
      value: kpis.totalRegistros,
      sub: `${activeBatch.sheets.length} ${activeBatch.sheets.length === 1 ? 'aba lida' : 'abas lidas'}`,
      onClick: () => setActiveModule('imoveis'),
    },
    {
      label: 'Imóveis únicos',
      value: kpis.imoveisUnicos,
      sub: kpis.duplicidades > 0 ? `${formatNumber(kpis.duplicidades)} duplicidades` : 'Sem duplicidades',
      onClick: () => setActiveModule('imoveis'),
    },
    {
      label: 'Endereços únicos',
      value: kpis.enderecosUnicos,
      sub: `${formatNumber(kpis.comCoordenadas)} com coordenadas`,
      onClick: () => setActiveModule('mapa'),
    },
    {
      label: 'Executivos',
      value: kpis.executivos,
      sub: 'Com carteira ativa',
      onClick: () => setActiveModule('executivos'),
    },
    {
      label: 'Carteiras',
      value: kpis.carteiras,
      sub: 'Carteiras distintas',
      onClick: () => setActiveModule('carteiras'),
    },
    {
      label: 'Cidades',
      value: kpis.cidades,
      sub: 'Municípios atendidos',
      onClick: () => setActiveModule('territorial'),
    },
    {
      label: 'Imóveis transferidos',
      value: kpis.transferidos,
      sub: comparison ? `${comparison.basePeriodLabel} → ${comparison.targetPeriodLabel}` : 'Importe 2+ períodos',
      accent: kpis.transferidos > 0,
      onClick: () => setActiveModule('comparativo'),
    },
    {
      label: 'Imóveis novos',
      value: kpis.novos,
      sub: comparison ? `Entradas em ${comparison.targetPeriodLabel}` : 'Importe 2+ períodos',
      onClick: () => setActiveModule('comparativo'),
    },
    {
      label: 'Sem responsável',
      value: kpis.semResponsavel,
      sub:
        kpis.totalRegistros > 0
          ? `${formatPercent((kpis.semResponsavel / kpis.totalRegistros) * 100)} da base`
          : '0%',
      warn: kpis.semResponsavel > 0,
      onClick: () => {
        setFilters((f) => ({ ...f, statusFilter: 'sem_responsavel' }));
        setActiveModule('imoveis');
      },
    },
    {
      label: 'Divergências cadastrais',
      value: kpis.divergencias,
      sub: `${formatNumber(kpis.vagos)} imóveis vagos`,
      warn: kpis.divergencias > 0,
      onClick: () => setActiveModule('auditoria'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Contextual period & integrity line */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-[#6B7280]">
          <span>Base ativa:</span>{' '}
          <strong className="font-semibold text-[#202124]">{activeBatch.periodLabel}</strong>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>{activeBatch.fileName}</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span className="tabular-nums">
            Integridade {formatPercent(activeBatch.integrityPercent)}
          </span>
        </div>
        {comparison && (
          <button
            onClick={() => setActiveModule('movimentacoes')}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#E60000] hover:text-[#B80000] cursor-pointer"
          >
            <GitCompareArrows className="h-4 w-4" />
            Abrir Central de Movimentação ({comparison.basePeriodLabel} vs. {comparison.targetPeriodLabel})
          </button>
        )}
      </div>

      <FilterBar resultCount={filteredRecords.length} />

      {/* 10 Dynamic Executive KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            onClick={card.onClick}
            className="group rounded-lg border border-[#E5E7EB] bg-white p-4 text-left transition-colors hover:border-[#D1D5DB] hover:bg-[#FAFAFA] cursor-pointer"
          >
            <div className="text-[12px] font-medium text-[#6B7280] truncate">{card.label}</div>
            <div
              className={`mt-2 font-mono text-[24px] font-semibold tracking-tight tabular-nums ${
                card.accent
                  ? 'text-[#E60000]'
                  : card.warn
                  ? 'text-[#B45309]'
                  : 'text-[#202124]'
              }`}
            >
              {formatNumber(card.value)}
            </div>
            <div className="mt-1 text-[11px] text-[#6B7280] truncate">{card.sub}</div>
          </button>
        ))}
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Cities */}
        <div className="lg:col-span-2 rounded-lg border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F3F4F6]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#202124]">
                Concentração por cidade
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                Top 10 municípios por quantidade de registros importados
              </p>
            </div>
            <button
              onClick={() => setActiveModule('territorial')}
              className="text-[12px] font-medium text-[#E60000] hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver análise
            </button>
          </div>
          <div className="mt-4 h-[280px] w-full">
            {cityData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cityData} layout="vertical" margin={{ top: 4, right: 20, left: 16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fontSize: 11, fill: '#202124' }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatNumber(Number(val)), 'Registros']}
                    contentStyle={{
                      borderRadius: 6,
                      border: '1px solid #E5E7EB',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="total" fill="#E60000" radius={[0, 4, 4, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-[13px] text-[#6B7280]">
                Sem dados de cidade disponíveis para os filtros selecionados.
              </div>
            )}
          </div>
        </div>

        {/* Portfolio Distribution */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F3F4F6]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#202124]">
                Distribuição por carteira
              </h2>
              <p className="text-[12px] text-[#6B7280]">Participação relativa na base ativa</p>
            </div>
          </div>
          <div className="mt-4 h-[190px] w-full">
            {portfolioData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={portfolioData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {portfolioData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: unknown) => [formatNumber(Number(val)), 'Registros']}
                    contentStyle={{
                      borderRadius: 6,
                      border: '1px solid #E5E7EB',
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-[13px] text-[#6B7280]">
                Sem carteiras mapeadas.
              </div>
            )}
          </div>
          <div className="mt-2 space-y-1.5 max-h-[120px] overflow-y-auto">
            {portfolioData.map((p, idx) => (
              <div key={p.name} className="flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate text-[#374151]">{p.name}</span>
                </div>
                <span className="font-mono font-medium text-[#202124] tabular-nums pl-2">
                  {formatNumber(p.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Second Charts Row: Movements & Top Executives */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Monthly movement breakdown */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F3F4F6]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#202124]">
                Indicadores de movimentação
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                {comparison
                  ? `Cruzamento ${comparison.basePeriodLabel} → ${comparison.targetPeriodLabel}`
                  : 'Importe pelo menos duas bases mensais para comparar movimentações'}
              </p>
            </div>
            {comparison && (
              <button
                onClick={() => setActiveModule('comparativo')}
                className="text-[12px] font-medium text-[#E60000] hover:underline whitespace-nowrap cursor-pointer"
              >
                Abrir comparativo
              </button>
            )}
          </div>
          <div className="mt-4 h-[250px] w-full">
            {comparison ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={movementData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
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
                  <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {movementData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center px-6">
                <p className="text-[13px] text-[#6B7280]">
                  Atualmente há apenas 1 período importado ({activeBatch.periodLabel}). Adicione um segundo arquivo mensal (ex.: novembro.xlsx) para habilitar o cruzamento automático.
                </p>
                <button
                  onClick={() => setActiveModule('importacao')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-4 py-2 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
                >
                  Importar segundo período
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Top Executives */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F3F4F6]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#202124]">
                Principais executivos por volume
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                Clique em um executivo abaixo para abrir o perfil completo
              </p>
            </div>
            <button
              onClick={() => setActiveModule('executivos')}
              className="text-[12px] font-medium text-[#E60000] hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver todos
            </button>
          </div>
          <div className="mt-4 h-[250px] w-full">
            {execData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={execData} layout="vertical" margin={{ top: 4, right: 20, left: 12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={135}
                    tick={{ fontSize: 11, fill: '#202124' }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatNumber(Number(val)), 'Registros']}
                    contentStyle={{
                      borderRadius: 6,
                      border: '1px solid #E5E7EB',
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="total"
                    fill="#202124"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={20}
                    onClick={(entry) => {
                      if (entry?.name && entry.name !== 'Sem responsável') {
                        openExecutiveProfile(String(entry.name));
                      }
                    }}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-[13px] text-[#6B7280]">
                Sem executivos identificados na base ativa.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Summary Tables */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Movements Table */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="text-[14px] font-semibold text-[#202124]">
              Movimentações comprovadas recentes
            </h2>
            <button
              onClick={() => setActiveModule('auditoria')}
              className="text-[12px] font-medium text-[#E60000] hover:underline cursor-pointer"
            >
              Auditoria completa
            </button>
          </div>
          {recentMovements.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#F9FAFB] text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Código</th>
                    <th className="px-4 py-2.5 font-medium">Tipo</th>
                    <th className="px-4 py-2.5 font-medium">Executivo (Antes → Depois)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {recentMovements.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => {
                        const ref = m.targetRecord || m.baseRecord;
                        if (ref) openRecordDrawer(ref);
                      }}
                      className="hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                        {m.codigoImovel}
                      </td>
                      <td className="px-4 py-2.5 text-[#374151] whitespace-nowrap">
                        {m.classification === 'novo'
                          ? 'Novo'
                          : m.classification === 'removido'
                          ? 'Removido'
                          : m.classification === 'transferido'
                          ? 'Transferido'
                          : 'Mantido'}
                      </td>
                      <td className="px-4 py-2.5 text-[#6B7280] truncate max-w-[240px]">
                        {m.executivoAntes || '—'} → {m.executivoDepois || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-[13px] text-[#6B7280]">
              {comparison
                ? 'Nenhuma movimentação registrada entre os períodos comparados.'
                : 'Aguardando importação de um segundo período para listar movimentações.'}
            </div>
          )}
        </div>

        {/* Divergences / Unassigned Snapshot */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="text-[14px] font-semibold text-[#202124]">
              Atenção cadastral e sem responsável
            </h2>
            <button
              onClick={() => setActiveModule('imoveis')}
              className="text-[12px] font-medium text-[#E60000] hover:underline cursor-pointer"
            >
              Ver registros
            </button>
          </div>
          {sampleDivergences.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#F9FAFB] text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Código</th>
                    <th className="px-4 py-2.5 font-medium">Cidade</th>
                    <th className="px-4 py-2.5 font-medium">Ocorrência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {sampleDivergences.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => openRecordDrawer(r)}
                      className="hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                        {r.codigoImovel || '(sem código)'}
                      </td>
                      <td className="px-4 py-2.5 text-[#374151] whitespace-nowrap">
                        {r.cidade || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-[#B45309] truncate max-w-[260px]">
                        {r.divergenceReasons[0] || 'Sem executivo responsável'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-[13px] text-[#6B7280]">
              Nenhuma divergência ou imóvel sem responsável nos filtros atuais.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
