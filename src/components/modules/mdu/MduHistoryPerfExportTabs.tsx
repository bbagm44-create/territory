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
import { Download, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { MduDatasetResult, MduSaleRecord } from '../../../engine/mduEngine';
import { formatNumber, formatPercent, normalizeText } from '../../../utils/formatters';
import {
  exportMduCondoReport,
  exportMduConflictsPdf,
  exportMduDetailedExcel,
  exportMduExecutiveIndividual,
  exportMduExecutivePdf,
  exportMduRankingExcel,
} from '../../../utils/mduExport';
import { STATUS_COLOR_MAP } from './MduAuditAndConflictTabs';

// ------------------------------------------------------------
// Módulo 5: Histórico por Condomínio
// ------------------------------------------------------------
export function MduCondoHistoryTab({
  dataset,
  initialCondoKey,
  onSelectRecord,
}: {
  dataset: MduDatasetResult;
  initialCondoKey: string;
  onSelectRecord: (rec: MduSaleRecord) => void;
}) {
  const [query, setQuery] = useState(initialCondoKey);
  const [selectedKey, setSelectedKey] = useState(initialCondoKey || dataset.condoList[0]?.cdImovelKey || '');

  const matchingCondos = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return dataset.condoList.slice(0, 30);
    return dataset.condoList
      .filter((c) =>
        normalizeText(`${c.cdImovel} ${c.condominioNome} ${c.enderecoCompleto} ${c.cidade} ${c.responsavelCadastrado}`).includes(q)
      )
      .slice(0, 30);
  }, [dataset.condoList, query]);

  const activeCondo =
    dataset.condoMap[selectedKey] ||
    matchingCondos[0] ||
    dataset.condoList[0] ||
    null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Search list */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden flex flex-col max-h-[680px]">
        <div className="p-3 border-b border-[#E5E7EB]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar CD_IMOVEL ou condomínio..."
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-9 pr-3 text-[12px]"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-[#F3F4F6]">
          {matchingCondos.map((c) => (
            <button
              key={c.cdImovelKey}
              onClick={() => setSelectedKey(c.cdImovelKey)}
              className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                activeCondo?.cdImovelKey === c.cdImovelKey ? 'bg-[#FEF2F2]/60' : 'hover:bg-[#F9FAFB]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[12px] font-semibold text-[#202124]">{c.cdImovel}</span>
                <span className="font-mono text-[11px] text-[#E60000] tabular-nums">{formatNumber(c.vendasBrutas)} VB</span>
              </div>
              <div className="mt-0.5 text-[11.5px] text-[#6B7280] truncate">{c.enderecoCompleto || c.condominioNome || '—'}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Condo detail panel */}
      <div className="lg:col-span-2 space-y-4">
        {activeCondo ? (
          <>
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[12px] text-[#E60000] font-semibold">CD_IMOVEL: {activeCondo.cdImovel}</div>
                  <h3 className="mt-0.5 text-[18px] font-semibold text-[#202124]">
                    {activeCondo.condominioNome || activeCondo.enderecoCompleto || 'Condomínio sem descrição'}
                  </h3>
                  <p className="text-[13px] text-[#6B7280]">
                    {[activeCondo.enderecoCompleto, activeCondo.nrCep, activeCondo.cidade].filter(Boolean).join(' · ') || 'Endereço não informado'}
                  </p>
                </div>
                <button
                  onClick={() => exportMduCondoReport(activeCondo)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar condomínio
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#E5E7EB] pt-4 text-[12px]">
                <div>
                  <div className="text-[#6B7280]">Responsável cadastrado</div>
                  <div className="mt-0.5 font-semibold text-[#202124]">
                    {activeCondo.responsavelCadastrado || <span className="text-[#B45309]">Sem responsável</span>}
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Coordenador</div>
                  <div className="mt-0.5 font-semibold text-[#202124]">{activeCondo.coordenador || '—'}</div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Vendas Brutas / Instalações</div>
                  <div className="mt-0.5 font-mono font-semibold text-[#202124] tabular-nums">
                    <span className="text-[#E60000]">{formatNumber(activeCondo.vendasBrutas)}</span> / {formatNumber(activeCondo.instalacoes)}
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Divergências</div>
                  <div className="mt-0.5 font-mono font-semibold text-[#B45309] tabular-nums">
                    {formatNumber(activeCondo.divergencias.length)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#F3F4F6] pt-3 text-[12px]">
                <div>
                  <strong className="text-[#202124]">Contratos ({activeCondo.contratosUnicos.length}):</strong>{' '}
                  <span className="font-mono text-[11px] text-[#6B7280]">{activeCondo.contratosUnicos.slice(0, 10).join(', ') || '—'}</span>
                </div>
                <div>
                  <strong className="text-[#202124]">Vendedores identificados:</strong>{' '}
                  <span className="text-[#6B7280]">{activeCondo.vendedoresIdentificados.join(', ') || 'Nenhum identificado'}</span>
                </div>
                <div>
                  <strong className="text-[#202124]">Produtos:</strong>{' '}
                  <span className="text-[#6B7280]">{activeCondo.produtos.join(', ') || '—'}</span>
                </div>
                <div>
                  <strong className="text-[#202124]">Canais:</strong>{' '}
                  <span className="text-[#6B7280]">{activeCondo.canais.join(', ') || '—'}</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E5E7EB] text-[13px] font-semibold text-[#202124]">
                Histórico completo de registros e divergências ({activeCondo.sales.length})
              </div>
              <div className="overflow-x-auto max-h-[360px]">
                <table className="w-full text-left text-[12px]">
                  <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                    <tr>
                      <th className="px-3.5 py-2 font-medium">Data</th>
                      <th className="px-3.5 py-2 font-medium">Contrato</th>
                      <th className="px-3.5 py-2 font-medium">Indicador</th>
                      <th className="px-3.5 py-2 font-medium">Vendedor / Login</th>
                      <th className="px-3.5 py-2 font-medium">Produto</th>
                      <th className="px-3.5 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {activeCondo.sales.map((s) => (
                      <tr key={s.id} onClick={() => onSelectRecord(s)} className="hover:bg-[#F9FAFB] cursor-pointer">
                        <td className="px-3.5 py-2 font-mono text-[#6B7280] whitespace-nowrap">{s.dtVendaDisplay || '—'}</td>
                        <td className="px-3.5 py-2 font-mono text-[#202124] whitespace-nowrap">{s.nrContrato || '—'}</td>
                        <td className="px-3.5 py-2 text-[#374151] whitespace-nowrap">{s.nmIndicadorNegocio || '—'}</td>
                        <td className="px-3.5 py-2 text-[#374151] whitespace-nowrap">{s.vendedorIdentificado || s.cdLoginVendedor || '—'}</td>
                        <td className="px-3.5 py-2 text-[#6B7280] truncate max-w-[160px]">{s.produtoAtual || '—'}</td>
                        <td className={`px-3.5 py-2 whitespace-nowrap ${STATUS_COLOR_MAP[s.status]}`}>{s.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-10 text-center text-[13px] text-[#6B7280]">
            Nenhum condomínio encontrado.
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Módulo 6: Performance Comercial MDU
// ------------------------------------------------------------
export function MduPerformanceTab({ dataset }: { dataset: MduDatasetResult }) {
  const [dimension, setDimension] = useState<'exec' | 'coord' | 'canal' | 'cidade' | 'condo'>('exec');

  const items =
    dimension === 'exec'
      ? dataset.byExecutive
      : dimension === 'coord'
      ? dataset.byCoordinator
      : dimension === 'canal'
      ? dataset.byChannel
      : dimension === 'cidade'
      ? dataset.byCity
      : dataset.byCondo;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E5E7EB]/60 p-1">
          {(
            [
              { id: 'exec', label: 'Por Executivo' },
              { id: 'coord', label: 'Por Coordenador' },
              { id: 'canal', label: 'Por Canal' },
              { id: 'cidade', label: 'Por Cidade' },
              { id: 'condo', label: 'Por Condomínio' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setDimension(t.id)}
              className={`rounded-md px-3 py-1.5 text-[12px] font-medium cursor-pointer ${
                dimension === t.id ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-[12px] text-[#6B7280]">
          Vendas Premium: <strong className="font-mono text-[#E60000] tabular-nums">{formatNumber(dataset.kpis.vendasPremium)}</strong>
          <span className="mx-2">·</span>
          Contratos únicos: <strong className="font-mono text-[#202124] tabular-nums">{formatNumber(dataset.kpis.totalContratos)}</strong>
        </div>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-[14px] font-semibold text-[#202124]">Ranking visual (Top 12)</h3>
        <div className="mt-3 h-[290px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={items.slice(0, 12)} margin={{ top: 8, right: 16, left: 0, bottom: 38 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#202124' }} angle={-24} textAnchor="end" height={64} />
              <YAxis tick={{ fontSize: 10, fill: '#6B7280' }} />
              <Tooltip contentStyle={{ borderRadius: 6, border: '1px solid #E5E7EB', fontSize: 12 }} />
              <Bar dataKey="vendasBrutas" name="Venda Bruta" fill="#E60000" radius={[3, 3, 0, 0]} maxBarSize={28} />
              <Bar dataKey="instalacoes" name="Instalação" fill="#202124" radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
              <tr>
                <th className="px-4 py-2.5 font-medium">#</th>
                <th className="px-4 py-2.5 font-medium">Descrição</th>
                <th className="px-4 py-2.5 font-medium text-right">Vendas Brutas</th>
                <th className="px-4 py-2.5 font-medium text-right">Instalações</th>
                <th className="px-4 py-2.5 font-medium text-right">Contratos únicos</th>
                <th className="px-4 py-2.5 font-medium text-right">Condomínios</th>
                <th className="px-4 py-2.5 font-medium text-right">Vendas Premium</th>
                <th className="px-4 py-2.5 font-medium text-right">Conflitos</th>
                <th className="px-4 py-2.5 font-medium text-right">Conversão (%)*</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {items.slice(0, 100).map((it, idx) => (
                <tr key={it.name} className="hover:bg-[#F9FAFB]">
                  <td className="px-4 py-2 font-mono text-[#6B7280]">{idx + 1}</td>
                  <td className="px-4 py-2 font-medium text-[#202124]">{it.name}</td>
                  <td className="px-4 py-2 text-right font-mono font-semibold text-[#E60000] tabular-nums">{formatNumber(it.vendasBrutas)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#202124] tabular-nums">{formatNumber(it.instalacoes)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">{formatNumber(it.contratosUnicos)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">{formatNumber(it.condominiosUnicos)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#374151] tabular-nums">{formatNumber(it.vendasPremium)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#B45309] tabular-nums">{formatNumber(it.conflitos)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#CA8A04] tabular-nums">
                    {it.conversaoPct !== null ? formatPercent(it.conversaoPct) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#E5E7EB] px-4 py-2 text-[11px] text-[#6B7280]">
          * Conversão só é calculada quando existe denominador confiável de condomínios na base de carteira (executivos e coordenadores).
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Módulo 7: Exportação MDU
// ------------------------------------------------------------
export function MduExportTab({ dataset }: { dataset: MduDatasetResult }) {
  const [selectedExec, setSelectedExec] = useState(dataset.byExecutive[0]?.name ?? '');
  const [selectedCondo, setSelectedCondo] = useState(dataset.condoList[0]?.cdImovelKey ?? '');

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[#202124]">
          <FileText className="h-5 w-5 text-[#E60000]" />
          Relatório executivo PDF
        </div>
        <p className="text-[13px] text-[#6B7280]">
          Consolidado com os 12 indicadores principais, ranking Top 15 executivos e regras documentadas de cálculo e integridade.
        </p>
        <button onClick={() => exportMduExecutivePdf(dataset)} className="inline-flex h-9 items-center gap-2 rounded-md bg-[#E60000] px-4 text-[12px] font-medium text-white hover:bg-[#B80000] cursor-pointer">
          <Download className="h-4 w-4" /> Baixar PDF Executivo
        </button>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[#202124]">
          <FileSpreadsheet className="h-5 w-5 text-[#15803D]" />
          Relatório detalhado Excel
        </div>
        <p className="text-[13px] text-[#6B7280]">
          Pasta Excel com 5 abas: Resumo, Auditoria de Vendas completa, Central de Conflitos, Ranking de Executivos e Tabela de Logins.
        </p>
        <button onClick={() => exportMduDetailedExcel(dataset)} className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer">
          <Download className="h-4 w-4" /> Baixar Excel Detalhado
        </button>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[#202124]">
          <FileText className="h-5 w-5 text-[#B45309]" />
          Relatório de conflitos (PDF)
        </div>
        <p className="text-[13px] text-[#6B7280]">
          Lista de apontamentos fora da carteira, logins não identificados, imóveis vagos e divergências para conferência gerencial.
        </p>
        <button onClick={() => exportMduConflictsPdf(dataset)} className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer">
          <Download className="h-4 w-4" /> Baixar PDF de Conflitos
        </button>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-[#202124]">
          <FileSpreadsheet className="h-5 w-5 text-[#202124]" />
          Ranking de vendas (Excel)
        </div>
        <p className="text-[13px] text-[#6B7280]">
          Rankings completos por executivo, coordenador e cidade com Vendas Brutas, Instalações e contratos únicos.
        </p>
        <button onClick={() => exportMduRankingExcel(dataset)} className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer">
          <Download className="h-4 w-4" /> Baixar Ranking Excel
        </button>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="text-[15px] font-semibold text-[#202124]">Relatório individual por executivo</div>
        <select value={selectedExec} onChange={(e) => setSelectedExec(e.target.value)} className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[12px]">
          {dataset.byExecutive.map((e) => (
            <option key={e.name} value={e.name}>{e.name} ({formatNumber(e.vendasBrutas)} VB)</option>
          ))}
        </select>
        <button
          onClick={() => selectedExec && exportMduExecutiveIndividual(dataset, selectedExec)}
          disabled={!selectedExec}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] disabled:opacity-40 cursor-pointer"
        >
          <Download className="h-4 w-4" /> Exportar executivo (.xlsx)
        </button>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white p-5 space-y-3">
        <div className="text-[15px] font-semibold text-[#202124]">Relatório individual por condomínio</div>
        <select value={selectedCondo} onChange={(e) => setSelectedCondo(e.target.value)} className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[12px]">
          {dataset.condoList.slice(0, 200).map((c) => (
            <option key={c.cdImovelKey} value={c.cdImovelKey}>
              {c.cdImovel} — {(c.condominioNome || c.enderecoCompleto || '').slice(0, 40)}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            const condo = dataset.condoMap[selectedCondo];
            if (condo) exportMduCondoReport(condo);
          }}
          disabled={!selectedCondo}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] disabled:opacity-40 cursor-pointer"
        >
          <Download className="h-4 w-4" /> Exportar condomínio (.xlsx)
        </button>
      </div>
    </div>
  );
}
