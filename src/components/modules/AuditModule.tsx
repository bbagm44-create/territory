import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { AuditEvent } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { downloadXlsx, formatNumber } from '../../utils/formatters';

const TYPE_LABELS: Record<AuditEvent['type'], string> = {
  transferencia: 'Transferência',
  mudanca_executivo: 'Mudança de executivo',
  mudanca_carteira: 'Mudança de carteira',
  novo_imovel: 'Novo imóvel',
  removido: 'Removido da base',
  vago: 'Imóvel vago',
  divergencia_cadastral: 'Divergência cadastral',
  duplicidade: 'Duplicidade',
  chave_ausente: 'Chave ausente',
  sem_coordenada: 'Sem coordenada',
};

export function AuditModule() {
  const { batches, auditEvents, openRecordById } = useTerritory();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditEvents.filter((ev) => {
      if (typeFilter && ev.type !== typeFilter) return false;
      if (severityFilter && ev.severity !== severityFilter) return false;
      if (q) {
        const hay = `${ev.codigoImovel} ${ev.descricao} ${ev.origem} ${ev.valorAnterior ?? ''} ${ev.valorAtual ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditEvents, search, typeFilter, severityFilter]);

  const counts = useMemo(() => {
    let alta = 0;
    let media = 0;
    let baixa = 0;
    let info = 0;
    for (const ev of auditEvents) {
      if (ev.severity === 'alta') alta++;
      else if (ev.severity === 'media') media++;
      else if (ev.severity === 'baixa') baixa++;
      else info++;
    }
    return { alta, media, baixa, info };
  }, [auditEvents]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  const handleExport = () => {
    downloadXlsx(
      [
        {
          name: 'Auditoria',
          rows: filtered.map((ev) => ({
            Periodo: ev.periodLabel,
            Comparativo: ev.comparisonPair || '',
            Tipo: TYPE_LABELS[ev.type] || ev.type,
            Severidade: ev.severity,
            CodigoImovel: ev.codigoImovel,
            Descricao: ev.descricao,
            Campo: ev.campo || '',
            ValorAnterior: ev.valorAnterior || '',
            ValorAtual: ev.valorAtual || '',
            Origem: ev.origem,
          })),
        },
      ],
      'auditoria_movimentacoes_claro.xlsx'
    );
  };

  return (
    <div className="space-y-5">
      {/* Severity Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <button
          onClick={() => setSeverityFilter(severityFilter === 'alta' ? '' : 'alta')}
          className={`rounded-lg border p-4 text-left cursor-pointer ${
            severityFilter === 'alta'
              ? 'border-[#E60000] bg-[#FEF2F2]/40'
              : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
          }`}
        >
          <div className="text-[12px] text-[#6B7280]">Alta criticidade</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#B91C1C] tabular-nums">
            {formatNumber(counts.alta)}
          </div>
          <div className="text-[11px] text-[#6B7280]">Removidos, chaves ausentes, diverg.</div>
        </button>
        <button
          onClick={() => setSeverityFilter(severityFilter === 'media' ? '' : 'media')}
          className={`rounded-lg border p-4 text-left cursor-pointer ${
            severityFilter === 'media'
              ? 'border-[#E60000] bg-[#FEF2F2]/40'
              : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
          }`}
        >
          <div className="text-[12px] text-[#6B7280]">Média criticidade</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#B45309] tabular-nums">
            {formatNumber(counts.media)}
          </div>
          <div className="text-[11px] text-[#6B7280]">Trocas de executivo/carteira e dup.</div>
        </button>
        <button
          onClick={() => setSeverityFilter(severityFilter === 'baixa' ? '' : 'baixa')}
          className={`rounded-lg border p-4 text-left cursor-pointer ${
            severityFilter === 'baixa'
              ? 'border-[#E60000] bg-[#FEF2F2]/40'
              : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
          }`}
        >
          <div className="text-[12px] text-[#6B7280]">Baixa criticidade</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#374151] tabular-nums">
            {formatNumber(counts.baixa)}
          </div>
          <div className="text-[11px] text-[#6B7280]">Vagos / pendentes</div>
        </button>
        <button
          onClick={() => setSeverityFilter(severityFilter === 'info' ? '' : 'info')}
          className={`rounded-lg border p-4 text-left cursor-pointer ${
            severityFilter === 'info'
              ? 'border-[#E60000] bg-[#FEF2F2]/40'
              : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
          }`}
        >
          <div className="text-[12px] text-[#6B7280]">Informativos</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#15803D] tabular-nums">
            {formatNumber(counts.info)}
          </div>
          <div className="text-[11px] text-[#6B7280]">Novos imóveis registrados</div>
        </button>
      </div>

      {/* Filters & Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar código, executivo ou arquivo..."
              className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-9 pr-3 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filtrar por tipo de evento"
            className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] text-[#202124] cursor-pointer"
          >
            <option value="">Todos os tipos</option>
            {Object.entries(TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleExport}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar log (.xlsx)
        </button>
      </div>

      {/* Audit Log Table */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
              <tr>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">Período</th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">Tipo</th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">Severidade</th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">Código</th>
                <th className="px-4 py-2.5 font-medium">Descrição auditada</th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">Origem (Arquivo · Aba · Linha)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filtered.slice(0, 250).map((ev) => (
                <tr
                  key={ev.id}
                  onClick={() => {
                    if (ev.recordRefId) openRecordById(ev.recordRefId);
                  }}
                  className={`hover:bg-[#F9FAFB] ${ev.recordRefId ? 'cursor-pointer' : ''}`}
                >
                  <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                    {ev.comparisonPair || ev.periodLabel}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[#202124] whitespace-nowrap">
                    {TYPE_LABELS[ev.type] || ev.type}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span
                      className={
                        ev.severity === 'alta'
                          ? 'font-medium text-[#B91C1C]'
                          : ev.severity === 'media'
                          ? 'font-medium text-[#B45309]'
                          : ev.severity === 'info'
                          ? 'text-[#15803D]'
                          : 'text-[#6B7280]'
                      }
                    >
                      {ev.severity === 'alta'
                        ? 'Alta'
                        : ev.severity === 'media'
                        ? 'Média'
                        : ev.severity === 'info'
                        ? 'Info'
                        : 'Baixa'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                    {ev.codigoImovel}
                  </td>
                  <td className="px-4 py-2.5 text-[#374151]">{ev.descricao}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
                    {ev.origem}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[13px] text-[#6B7280]">
                    Nenhum evento de auditoria encontrado para os filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 250 && (
          <div className="border-t border-[#E5E7EB] px-4 py-2.5 text-[12px] text-[#6B7280]">
            Exibindo 250 de {formatNumber(filtered.length)} eventos. Exporte o log completo acima para análise integral.
          </div>
        )}
      </div>
    </div>
  );
}
