import { useMemo, useState } from 'react';
import { ArrowLeft, Download, Search, User } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { downloadXlsx, formatNumber } from '../../utils/formatters';

export function ExecutivesModule() {
  const {
    batches,
    executiveProfiles,
    comparison,
    selectedExecutiveName,
    openExecutiveProfile,
    closeExecutiveProfile,
    openRecordDrawer,
  } = useTerritory();

  const [search, setSearch] = useState('');
  const [profileTab, setProfileTab] = useState<'imoveis' | 'movimentacoes'>('imoveis');

  const filteredExecutives = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return executiveProfiles;
    return executiveProfiles.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.coordenadores.some((c) => c.toLowerCase().includes(q)) ||
        e.carteiras.some((c) => c.toLowerCase().includes(q)) ||
        e.cidades.some((c) => c.toLowerCase().includes(q))
    );
  }, [executiveProfiles, search]);

  const activeProfile = useMemo(() => {
    if (!selectedExecutiveName) return null;
    return executiveProfiles.find((e) => e.name === selectedExecutiveName) ?? null;
  }, [executiveProfiles, selectedExecutiveName]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  // Individual Executive Profile View
  if (activeProfile) {
    const handleExportProfile = () => {
      downloadXlsx(
        [
          {
            name: 'Imoveis',
            rows: activeProfile.records.map((r) => ({
              Codigo: r.codigoImovel,
              Endereco: r.enderecoCompleto,
              Bairro: r.bairro,
              Cidade: r.cidade,
              UF: r.uf,
              Carteira: r.carteira,
              Coordenador: r.coordenador,
              Status: r.status,
              ArquivoOrigem: r.sourceFileName,
              Aba: r.sheetName,
              Linha: r.rawRowNumber,
            })),
          },
          {
            name: 'Movimentacoes',
            rows: activeProfile.movimentacoes.map((m) => ({
              Codigo: m.codigoImovel,
              Classificacao: m.classification,
              ExecutivoAntes: m.executivoAntes,
              ExecutivoDepois: m.executivoDepois,
              CarteiraAntes: m.carteiraAntes,
              CarteiraDepois: m.carteiraDepois,
              Cidade: m.cidade,
            })),
          },
        ],
        `executivo_${activeProfile.name.replace(/\W+/g, '_').toLowerCase()}.xlsx`
      );
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={closeExecutiveProfile}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6B7280] hover:text-[#202124] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para lista de executivos
          </button>
          <button
            onClick={handleExportProfile}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3.5 text-[13px] font-medium text-[#202124] hover:bg-[#F5F6F8] cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Exportar carteira (.xlsx)
          </button>
        </div>

        {/* Profile Header Card */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF2F2] text-[#E60000] shrink-0">
                <User className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold tracking-tight text-[#202124]">
                  {activeProfile.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
                  <span>
                    Coordenador:{' '}
                    <strong className="font-medium text-[#202124]">
                      {activeProfile.coordenadores.join(', ') || 'Não informado'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Carteiras:{' '}
                    <strong className="font-medium text-[#202124]">
                      {activeProfile.carteiras.join(', ') || 'Não informada'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 border-t border-[#E5E7EB] pt-5">
            <div>
              <div className="text-[11px] text-[#6B7280]">Registros / Imóveis</div>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#202124] tabular-nums">
                {formatNumber(activeProfile.totalImoveis)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Imóveis únicos</div>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#202124] tabular-nums">
                {formatNumber(activeProfile.imoveisUnicos)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Endereços únicos</div>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#202124] tabular-nums">
                {formatNumber(activeProfile.enderecosUnicos)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Cidades atendidas</div>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#202124] tabular-nums">
                {formatNumber(activeProfile.cidades.length)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Imóveis recebidos</div>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#15803D] tabular-nums">
                +{formatNumber(activeProfile.recebidos)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6B7280]">Imóveis transferidos</div>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#E60000] tabular-nums">
                -{formatNumber(activeProfile.transferidos)}
              </div>
            </div>
          </div>

          {activeProfile.cidades.length > 0 && (
            <div className="mt-5 border-t border-[#F3F4F6] pt-4 text-[12px] text-[#6B7280]">
              <strong className="font-medium text-[#202124]">Cidades atendidas:</strong>{' '}
              {activeProfile.cidades.join(' · ')}
            </div>
          )}
        </div>

        {/* Profile Tabs */}
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E5E7EB]/60 p-1">
          <button
            onClick={() => setProfileTab('imoveis')}
            className={`rounded-md px-3.5 py-1.5 text-[12px] font-medium cursor-pointer ${
              profileTab === 'imoveis'
                ? 'bg-white text-[#202124] shadow-xs'
                : 'text-[#6B7280] hover:text-[#202124]'
            }`}
          >
            Imóveis vinculados ({formatNumber(activeProfile.records.length)})
          </button>
          <button
            onClick={() => setProfileTab('movimentacoes')}
            className={`rounded-md px-3.5 py-1.5 text-[12px] font-medium cursor-pointer ${
              profileTab === 'movimentacoes'
                ? 'bg-white text-[#202124] shadow-xs'
                : 'text-[#6B7280] hover:text-[#202124]'
            }`}
          >
            Histórico de movimentações ({formatNumber(activeProfile.movimentacoes.length)})
          </button>
        </div>

        {/* Tab content */}
        {profileTab === 'imoveis' ? (
          <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Código</th>
                    <th className="px-4 py-2.5 font-medium">Endereço</th>
                    <th className="px-4 py-2.5 font-medium">Cidade / UF</th>
                    <th className="px-4 py-2.5 font-medium">Carteira</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Origem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {activeProfile.records.slice(0, 200).map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => openRecordDrawer(r)}
                      className="hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-[#202124] whitespace-nowrap">
                        {r.codigoImovel || '(sem código)'}
                      </td>
                      <td className="px-4 py-2.5 text-[#374151]">{r.enderecoCompleto || '—'}</td>
                      <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                        {[r.cidade, r.uf].filter(Boolean).join(' - ') || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-[#374151] whitespace-nowrap">
                        {r.carteira || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                        {r.status || (r.isVacant ? 'Vago' : '—')}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#6B7280] whitespace-nowrap">
                        {r.sheetName} · L{r.rawRowNumber}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {activeProfile.records.length > 200 && (
              <div className="border-t border-[#E5E7EB] px-4 py-2.5 text-[12px] text-[#6B7280]">
                Exibindo 200 de {formatNumber(activeProfile.records.length)} registros. Exporte em Excel acima para obter a lista completa.
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
            {activeProfile.movimentacoes.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Código</th>
                      <th className="px-4 py-2.5 font-medium">Tipo</th>
                      <th className="px-4 py-2.5 font-medium">Executivo (Antes → Depois)</th>
                      <th className="px-4 py-2.5 font-medium">Carteira (Antes → Depois)</th>
                      <th className="px-4 py-2.5 font-medium">Cidade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {activeProfile.movimentacoes.map((m) => (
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
                            : 'Transferido'}
                        </td>
                        <td className="px-4 py-2.5 text-[#374151]">
                          {m.executivoAntes || '—'} → {m.executivoDepois || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-[#6B7280]">
                          {m.carteiraAntes || '—'} → {m.carteiraDepois || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-[#6B7280] whitespace-nowrap">
                          {m.cidade || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-5 py-10 text-center text-[13px] text-[#6B7280]">
                {comparison
                  ? `Nenhuma movimentação registrada para ${activeProfile.name} entre ${comparison.basePeriodLabel} e ${comparison.targetPeriodLabel}.`
                  : 'Importe pelo menos dois períodos mensais para acompanhar o histórico de movimentações.'}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Executives Directory
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar executivo, coordenador, carteira..."
            className="h-9 w-full rounded-md border border-[#E5E7EB] bg-white pl-9 pr-3 text-[13px] text-[#202124] focus:border-[#E60000] focus:outline-none"
          />
        </div>
        <div className="text-[12px] text-[#6B7280] tabular-nums">
          {formatNumber(filteredExecutives.length)}{' '}
          {filteredExecutives.length === 1 ? 'executivo listado' : 'executivos listados'} · Clique para abrir perfil
        </div>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[12px] text-[#6B7280]">
              <tr>
                <th className="px-4 py-3 font-medium">Executivo</th>
                <th className="px-4 py-3 font-medium">Coordenador</th>
                <th className="px-4 py-3 font-medium">Carteiras</th>
                <th className="px-4 py-3 font-medium text-right">Imóveis</th>
                <th className="px-4 py-3 font-medium text-right">Endereços</th>
                <th className="px-4 py-3 font-medium text-right">Cidades</th>
                {comparison && (
                  <>
                    <th className="px-4 py-3 font-medium text-right">Recebidos</th>
                    <th className="px-4 py-3 font-medium text-right">Transferidos</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filteredExecutives.map((exec) => (
                <tr
                  key={exec.name}
                  onClick={() => openExecutiveProfile(exec.name)}
                  className="hover:bg-[#F9FAFB] cursor-pointer"
                >
                  <td className="px-4 py-3 font-semibold text-[#202124]">
                    {exec.name === 'Sem responsável' ? (
                      <span className="text-[#B45309]">{exec.name}</span>
                    ) : (
                      exec.name
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#6B7280] max-w-[180px] truncate">
                    {exec.coordenadores.join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-[#374151] max-w-[200px] truncate">
                    {exec.carteiras.join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#202124]">
                    {formatNumber(exec.totalImoveis)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {formatNumber(exec.enderecosUnicos)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {formatNumber(exec.cidades.length)}
                  </td>
                  {comparison && (
                    <>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15803D]">
                        +{formatNumber(exec.recebidos)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#E60000]">
                        -{formatNumber(exec.transferidos)}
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
