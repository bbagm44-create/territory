import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Info } from 'lucide-react';
import { MduDatasetResult } from '../../../engine/mduEngine';
import { formatNumber, formatPercent } from '../../../utils/formatters';

const COLORS = ['#E60000', '#202124', '#52525B', '#9CA3AF', '#DC2626', '#4B5563', '#D97706', '#0369A1'];

interface Props {
  dataset: MduDatasetResult;
  onJumpToTab: (tab: string) => void;
  onSelectCondo: (cdImovelKey: string) => void;
}

export function MduDashboardTab({ dataset, onJumpToTab, onSelectCondo }: Props) {
  const { kpis } = dataset;

  const grossVsInstallData = [
    { name: 'Venda Bruta', value: kpis.vendasBrutas, fill: '#E60000' },
    { name: 'Instalação', value: kpis.instalacoes, fill: '#202124' },
  ];

  const kpiCards = [
    { label: 'Total de imóveis', value: kpis.totalImoveis, sub: 'CD_IMOVEL únicos' },
    { label: 'Total de condomínios', value: kpis.totalCondominios, sub: 'Base + carteiras' },
    { label: 'Total de contratos', value: kpis.totalContratos, sub: 'NR_CONTRATO únicos' },
    { label: 'Vendas Brutas', value: kpis.vendasBrutas, sub: 'Indicador separado', accent: true },
    { label: 'Instalações', value: kpis.instalacoes, sub: 'Não somado à venda' },
    { label: 'Executivos vendedores', value: kpis.executivosVendedores, sub: 'Com registro de venda' },
    { label: 'Coordenadores', value: kpis.coordenadores, sub: 'Mapeados na base' },
    { label: 'Condomínios com vendas', value: kpis.condominiosComVendas, sub: kpis.totalCondominios > 0 ? formatPercent((kpis.condominiosComVendas / kpis.totalCondominios) * 100) : '—' },
    { label: 'Condomínios sem vendas', value: kpis.condominiosSemVendas, sub: 'Sem venda bruta' },
    { label: 'Vendas Premium', value: kpis.vendasPremium, sub: 'Canal / aba Premium' },
    { label: 'Outros canais', value: kpis.vendasOutrosCanais, sub: 'Vendas brutas não-Premium' },
    {
      label: 'Divergências de atribuição',
      value: kpis.divergenciasAtribuicao,
      sub: 'Abrir Central de Conflitos',
      warn: kpis.divergenciasAtribuicao > 0,
      onClick: () => onJumpToTab('conflitos'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 9 Expected Sheets Integrity Strip */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3F4F6]">
          <div className="text-[13px] font-semibold text-[#202124]">
            Conferência das 9 abas de referência ({dataset.fileName})
          </div>
          <div className="text-[11px] text-[#6B7280] tabular-nums">
            {dataset.sheetStatuses.filter((s) => s.found).length}/9 abas localizadas
            {kpis.duplicidadesExatas > 0 && ` · ${formatNumber(kpis.duplicidadesExatas)} duplicidades exatas preservadas`}
            {kpis.contratosMultiProdutos > 0 && ` · ${formatNumber(kpis.contratosMultiProdutos)} reg. em contratos multiproduto`}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-[11px]">
          {dataset.sheetStatuses.map((sh) => (
            <div
              key={sh.expectedName}
              className={`rounded border px-2.5 py-2 ${
                sh.found
                  ? 'border-[#E5E7EB] bg-[#F9FAFB] text-[#202124]'
                  : 'border-dashed border-amber-300 bg-amber-50/50 text-amber-800'
              }`}
            >
              <div className="flex items-center gap-1.5 font-medium truncate" title={sh.expectedName}>
                {sh.found && <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] shrink-0" />}
                <span className="truncate">{sh.expectedName}</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#6B7280] tabular-nums">
                {sh.found ? `${formatNumber(sh.rowCount)} linhas · ${sh.columnCount} col.` : 'Aba ausente'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 12 KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {kpiCards.map((c) => (
          <div
            key={c.label}
            onClick={c.onClick}
            className={`rounded-lg border border-[#E5E7EB] bg-white p-3.5 ${
              c.onClick ? 'cursor-pointer hover:border-[#E60000]' : ''
            }`}
          >
            <div className="text-[11px] font-medium text-[#6B7280] truncate">{c.label}</div>
            <div
              className={`mt-1.5 font-mono text-[22px] font-semibold tabular-nums ${
                c.accent ? 'text-[#E60000]' : c.warn ? 'text-[#B45309]' : 'text-[#202124]'
              }`}
            >
              {formatNumber(c.value)}
            </div>
            <div className="text-[11px] text-[#6B7280] truncate">{c.sub}</div>
          </div>
        ))}
      </section>

      {/* Integrity rule note */}
      <div className="flex items-start gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-[12px] text-[#6B7280]">
        <Info className="h-4 w-4 text-[#E60000] shrink-0 mt-0.5" />
        <span>
          <strong>Regra de contabilização:</strong> Venda Bruta e Instalação são exibidas separadamente com base em <span className="font-mono">NM_INDICADOR_NEGOCIO</span>. Contratos usam contagem única de <span className="font-mono">NR_CONTRATO</span>.
        </span>
      </div>

      {/* 8 Dynamic Recharts Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Vendas por coordenador */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">1. Vendas por coordenador</h3>
          <p className="text-[11px] text-[#6B7280]">Vendas Brutas vs Instalações</p>
          <div className="mt-3 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dataset.byCoordinator.slice(0, 10)} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#202124' }} angle={-22} textAnchor="end" height={58} />
                <YAxis tick={{ fontSize: 10, fill: '#6B7280' }} />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="vendasBrutas" name="Venda Bruta" fill="#E60000" radius={[3, 3, 0, 0]} maxBarSize={24} />
                <Bar dataKey="instalacoes" name="Instalação" fill="#202124" radius={[3, 3, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Vendas por executivo */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">2. Vendas por executivo (Top 10)</h3>
          <p className="text-[11px] text-[#6B7280]">Vendedor identificado por login confiável</p>
          <div className="mt-3 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dataset.byExecutive.slice(0, 10)} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#6B7280' }} />
                <YAxis type="category" dataKey="name" width={125} tick={{ fontSize: 10, fill: '#202124' }} />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                <Bar dataKey="vendasBrutas" name="Venda Bruta" fill="#E60000" radius={[0, 3, 3, 0]} maxBarSize={18} />
                <Bar dataKey="instalacoes" name="Instalação" fill="#202124" radius={[0, 3, 3, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Vendas por cidade */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">3. Vendas por cidade</h3>
          <p className="text-[11px] text-[#6B7280]">Top 10 municípios em Vendas Brutas</p>
          <div className="mt-3 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dataset.byCity.slice(0, 10)} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#202124' }} angle={-22} textAnchor="end" height={58} />
                <YAxis tick={{ fontSize: 10, fill: '#6B7280' }} />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                <Bar dataKey="vendasBrutas" name="Venda Bruta" fill="#202124" radius={[3, 3, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Vendas por canal */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">4. Vendas por canal</h3>
          <p className="text-[11px] text-[#6B7280]">Distribuição por NM_CANAL_VENDA_GRUPO</p>
          <div className="mt-3 h-[260px] flex items-center gap-4">
            <div className="h-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dataset.byChannel.slice(0, 8)}
                    dataKey="vendasBrutas"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {dataset.byChannel.slice(0, 8).map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-44 space-y-1.5 max-h-[220px] overflow-y-auto text-[11px]">
              {dataset.byChannel.slice(0, 8).map((ch, idx) => (
                <div key={ch.name} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ background: COLORS[idx % COLORS.length] }} />
                    <span className="truncate text-[#374151]">{ch.name}</span>
                  </span>
                  <span className="font-mono font-medium text-[#202124] tabular-nums">{formatNumber(ch.vendasBrutas)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Vendas por condomínio */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">5. Vendas por condomínio (Top 10)</h3>
          <p className="text-[11px] text-[#6B7280]">Identificados prioritariamente por CD_IMOVEL</p>
          <div className="mt-3 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dataset.byCondo.slice(0, 10)} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#6B7280' }} />
                <YAxis type="category" dataKey="name" width={155} tick={{ fontSize: 9.5, fill: '#202124' }} />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                <Bar dataKey="vendasBrutas" name="Venda Bruta" fill="#E60000" radius={[0, 3, 3, 0]} maxBarSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Evolução diária */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">6. Evolução diária</h3>
          <p className="text-[11px] text-[#6B7280]">Histórico por DT_VENDA</p>
          <div className="mt-3 h-[260px]">
            {dataset.dailyEvolution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dataset.dailyEvolution} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6B7280' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#6B7280' }} />
                  <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="vendasBrutas" name="Venda Bruta" stroke="#E60000" fill="#E60000" fillOpacity={0.12} strokeWidth={2} />
                  <Area type="monotone" dataKey="instalacoes" name="Instalação" stroke="#202124" fill="#202124" fillOpacity={0.08} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-[13px] text-[#6B7280]">
                Nenhuma data válida encontrada em DT_VENDA.
              </div>
            )}
          </div>
        </div>

        {/* 7. Comparativo Venda Bruta vs Instalação */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-[14px] font-semibold text-[#202124]">7. Comparativo Venda Bruta vs. Instalação</h3>
          <p className="text-[11px] text-[#6B7280]">
            Taxa de efetivação (Instalação ÷ Venda Bruta):{' '}
            <strong className="text-[#202124] tabular-nums">
              {kpis.vendasBrutas > 0 ? formatPercent((kpis.instalacoes / kpis.vendasBrutas) * 100) : '—'}
            </strong>
          </p>
          <div className="mt-3 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={grossVsInstallData} margin={{ top: 12, right: 20, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#202124' }} />
                <YAxis tick={{ fontSize: 10, fill: '#6B7280' }} />
                <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
                <Bar dataKey="value" name="Quantidade (QT)" radius={[4, 4, 0, 0]} maxBarSize={72}>
                  {grossVsInstallData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 8. Ranking de executivos */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
            <div>
              <h3 className="text-[14px] font-semibold text-[#202124]">8. Ranking de executivos</h3>
              <p className="text-[11px] text-[#6B7280]">Maiores volumes de Venda Bruta e contratos únicos</p>
            </div>
            <button
              onClick={() => onJumpToTab('performance')}
              className="text-[12px] font-medium text-[#E60000] hover:underline cursor-pointer"
            >
              Ver completo
            </button>
          </div>
          <div className="overflow-x-auto max-h-[250px]">
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="px-4 py-2 font-medium">#</th>
                  <th className="px-4 py-2 font-medium">Executivo</th>
                  <th className="px-4 py-2 font-medium text-right">Venda Bruta</th>
                  <th className="px-4 py-2 font-medium text-right">Instalações</th>
                  <th className="px-4 py-2 font-medium text-right">Contratos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {dataset.byExecutive.slice(0, 12).map((e, i) => (
                  <tr key={e.name} className="hover:bg-[#F9FAFB]">
                    <td className="px-4 py-2 font-mono text-[#6B7280]">{i + 1}</td>
                    <td className="px-4 py-2 font-medium text-[#202124] truncate max-w-[180px]">{e.name}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold text-[#E60000] tabular-nums">
                      {formatNumber(e.vendasBrutas)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">
                      {formatNumber(e.instalacoes)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-[#6B7280] tabular-nums">
                      {formatNumber(e.contratosUnicos)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Quick link to top condos */}
      {dataset.condoList.length > 0 && (
        <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-[#202124]">
              Condomínios com maior volume (clique para abrir histórico)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F9FAFB] text-[#6B7280]">
                <tr>
                  <th className="px-4 py-2 font-medium">CD_IMOVEL</th>
                  <th className="px-4 py-2 font-medium">Endereço / Condomínio</th>
                  <th className="px-4 py-2 font-medium">Responsável</th>
                  <th className="px-4 py-2 font-medium text-right">Venda Bruta</th>
                  <th className="px-4 py-2 font-medium text-right">Instalações</th>
                  <th className="px-4 py-2 font-medium text-right">Divergências</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {dataset.condoList.slice(0, 8).map((c) => (
                  <tr
                    key={c.cdImovelKey}
                    onClick={() => onSelectCondo(c.cdImovelKey)}
                    className="hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <td className="px-4 py-2 font-mono font-medium text-[#202124]">{c.cdImovel}</td>
                    <td className="px-4 py-2 text-[#374151] truncate max-w-[280px]">{c.enderecoCompleto || c.condominioNome || '—'}</td>
                    <td className="px-4 py-2 text-[#6B7280]">{c.responsavelCadastrado || 'Sem responsável'}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold text-[#E60000] tabular-nums">{formatNumber(c.vendasBrutas)}</td>
                    <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">{formatNumber(c.instalacoes)}</td>
                    <td className="px-4 py-2 text-right font-mono text-[#B45309] tabular-nums">{formatNumber(c.divergencias.length)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
