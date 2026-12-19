import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, Plus, Search } from 'lucide-react';
import {
  MDU_STATUS_LIST,
  MduConfrontationStatus,
  MduDatasetResult,
  MduSaleRecord,
  saveLoginOverride,
} from '../../../engine/mduEngine';
import { formatNumber, normalizeText } from '../../../utils/formatters';

export const STATUS_COLOR_MAP: Record<MduConfrontationStatus, string> = {
  'VENDA REGULAR': 'text-[#15803D] font-medium',
  'VENDA FORA DA CARTEIRA': 'text-[#E60000] font-semibold',
  'CONDOMÍNIO VAGO': 'text-[#B45309] font-semibold',
  'LOGIN NÃO IDENTIFICADO': 'text-[#7C3AED] font-semibold',
  'DIVERGÊNCIA CADASTRAL': 'text-[#B91C1C] font-semibold',
  'NECESSITA AUDITORIA': 'text-[#0369A1] font-semibold',
};

// ------------------------------------------------------------
// Módulo 2: Auditoria de Vendas (15 exact columns)
// ------------------------------------------------------------
export function MduAuditTab({
  dataset,
  onSelectRecord,
}: {
  dataset: MduDatasetResult;
  onSelectRecord: (rec: MduSaleRecord) => void;
}) {
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return dataset.sales.filter((s) => {
      if (eventFilter && s.eventType !== eventFilter) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      if (q) {
        const hay = normalizeText(
          `${s.cdImovel} ${s.endereco} ${s.nrCep} ${s.executivoResponsavel} ${s.coordenador} ${s.cdLoginVendedor} ${s.vendedorIdentificado} ${s.nrContrato} ${s.dtVendaDisplay} ${s.nmIndicadorNegocio} ${s.produtoAtual} ${s.nmCanalVendaGrupo} ${s.nmCanalVendaSubgrupo} ${s.cidade}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dataset.sales, search, eventFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 rounded-lg border border-[#E5E7EB] bg-white p-3.5">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Pesquisar em todos os campos (CD_IMOVEL, contrato, login, produto, cidade...)"
            className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-9 pr-3 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={eventFilter}
          onChange={(e) => {
            setEventFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12px] text-[#202124] cursor-pointer"
        >
          <option value="">Todos os indicadores</option>
          <option value="VENDA_BRUTA">Venda Bruta</option>
          <option value="INSTALACAO">Instalação</option>
          <option value="OUTRO">Outro</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[12px] text-[#202124] cursor-pointer"
        >
          <option value="">Todos os status</option>
          {MDU_STATUS_LIST.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11.5px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
              <tr>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">CD_IMOVEL</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">ENDERECO</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">NR_CEP</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">EXECUTIVO resp.</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">COORDENADOR</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">CD_LOGIN_VENDEDOR</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">Vendedor</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">NR_CONTRATO</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">DT_VENDA</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">NM_INDICADOR_NEGOCIO</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">PRODUTO_ATUAL</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">CANAL_GRUPO</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">CANAL_SUBGRUPO</th>
                <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">QT</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">Cidade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onSelectRecord(r)} className="hover:bg-[#F9FAFB] cursor-pointer">
                  <td className="px-3 py-2 font-mono font-medium text-[#202124] whitespace-nowrap">{r.cdImovel || '—'}</td>
                  <td className="px-3 py-2 text-[#374151] max-w-[210px] truncate" title={r.endereco}>{r.endereco || '—'}</td>
                  <td className="px-3 py-2 font-mono text-[#6B7280] whitespace-nowrap">{r.nrCep || '—'}</td>
                  <td className="px-3 py-2 text-[#202124] whitespace-nowrap">{r.executivoResponsavel || 'Sem resp.'}</td>
                  <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">{r.coordenador || '—'}</td>
                  <td className="px-3 py-2 font-mono text-[#374151] whitespace-nowrap">{r.cdLoginVendedor || '—'}</td>
                  <td className="px-3 py-2 text-[#202124] whitespace-nowrap">{r.vendedorIdentificado || <span className="text-[#7C3AED]">Não ident.</span>}</td>
                  <td className="px-3 py-2 font-mono text-[#374151] whitespace-nowrap">
                    {r.nrContrato || '—'}
                    {r.contractMultiProductCount > 1 && <span className="ml-1 text-[10px] text-[#6B7280]">({r.contractMultiProductCount}p)</span>}
                  </td>
                  <td className="px-3 py-2 font-mono text-[#6B7280] whitespace-nowrap">{r.dtVendaDisplay || r.dtVendaRaw || '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-[#374151]">{r.nmIndicadorNegocio || '—'}</td>
                  <td className="px-3 py-2 text-[#374151] max-w-[160px] truncate">{r.produtoAtual || '—'}</td>
                  <td className="px-3 py-2 text-[#374151] whitespace-nowrap">{r.nmCanalVendaGrupo || '—'}</td>
                  <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">{r.nmCanalVendaSubgrupo || '—'}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#202124]">{formatNumber(r.qt)}</td>
                  <td className="px-3 py-2 text-[#6B7280] whitespace-nowrap">{r.cidade || '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={15} className="px-4 py-10 text-center text-[13px] text-[#6B7280]">
                    Nenhum registro encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[12px] text-[#6B7280]">
          <span className="tabular-nums">
            Página <strong className="text-[#202124]">{safePage}</strong> de <strong className="text-[#202124]">{totalPages}</strong> · {formatNumber(filtered.length)} registros
          </span>
          <div className="flex gap-1.5">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 disabled:opacity-40 cursor-pointer">
              <ChevronLeft className="h-3.5 w-3.5" /> Anterior
            </button>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 disabled:opacity-40 cursor-pointer">
              Próxima <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Módulo 3: Confronto Responsável × Vendedor
// ------------------------------------------------------------
export function MduConfrontationTab({
  dataset,
  onSelectRecord,
  onRefreshLogins,
}: {
  dataset: MduDatasetResult;
  onSelectRecord: (rec: MduSaleRecord) => void;
  onRefreshLogins: () => void;
}) {
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [showLookup, setShowLookup] = useState(false);
  const [newLogin, setNewLogin] = useState('');
  const [newSeller, setNewSeller] = useState('');
  const [newCoord, setNewCoord] = useState('');

  const rows = useMemo(
    () =>
      dataset.sales
        .filter((s) => !selectedStatus || s.status === selectedStatus)
        .slice(0, 200),
    [dataset.sales, selectedStatus]
  );

  const handleAddLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogin.trim() || !newSeller.trim()) return;
    saveLoginOverride(newLogin, newSeller, newCoord);
    setNewLogin('');
    setNewSeller('');
    setNewCoord('');
    onRefreshLogins();
  };

  return (
    <div className="space-y-5">
      {/* Neutral Governance Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E5E7EB] bg-white px-4 py-3 text-[12.5px] text-[#374151]">
        <Info className="h-4 w-4 text-[#E60000] shrink-0 mt-0.5" />
        <div>
          <strong>Nota metodológica:</strong> uma venda realizada por profissional diferente do executivo responsável pelo condomínio <strong>não comprova irregularidade</strong>. O cruzamento apresenta os fatos e dados de origem para conferência gerencial. Nenhuma associação de login é feita por aproximação de nomes.
        </div>
      </div>

      {/* 6 Status Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {MDU_STATUS_LIST.map((st) => {
          const count = dataset.kpis.statusCounts[st];
          const active = selectedStatus === st;
          return (
            <button
              key={st}
              onClick={() => setSelectedStatus(active ? '' : st)}
              className={`rounded-lg border p-3.5 text-left cursor-pointer ${
                active ? 'border-[#E60000] bg-[#FEF2F2]/40' : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFA]'
              }`}
            >
              <div className="text-[10.5px] font-medium text-[#6B7280] leading-tight">{st}</div>
              <div className={`mt-1.5 font-mono text-[22px] font-semibold tabular-nums ${STATUS_COLOR_MAP[st]}`}>
                {formatNumber(count)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Trusted Login Table Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12px] text-[#6B7280]">
          Base de carteiras: <strong className="text-[#202124]">{dataset.portfolioSourceLabel}</strong> · {formatNumber(dataset.loginLookup.length)} logins confiáveis carregados
        </div>
        <button
          onClick={() => setShowLookup((v) => !v)}
          className="h-8 rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#202124] hover:border-[#E60000] hover:text-[#E60000] cursor-pointer"
        >
          {showLookup ? 'Ocultar tabela de logins' : 'Gerenciar correspondência LOGIN → VENDEDOR'}
        </button>
      </div>

      {showLookup && (
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 space-y-4">
          <form onSubmit={handleAddLogin} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={newLogin}
              onChange={(e) => setNewLogin(e.target.value)}
              placeholder="CD_LOGIN_VENDEDOR"
              className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 font-mono text-[12px]"
            />
            <input
              type="text"
              value={newSeller}
              onChange={(e) => setNewSeller(e.target.value)}
              placeholder="Nome exato do vendedor"
              className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[12px]"
            />
            <input
              type="text"
              value={newCoord}
              onChange={(e) => setNewCoord(e.target.value)}
              placeholder="Coordenador (opcional)"
              className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[12px]"
            />
            <button
              type="submit"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#E60000] px-4 text-[12px] font-medium text-white hover:bg-[#B80000] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Associar login
            </button>
          </form>

          <div className="max-h-52 overflow-y-auto border border-[#E5E7EB] rounded">
            <table className="w-full text-left text-[11.5px]">
              <thead className="sticky top-0 bg-[#F9FAFB] text-[#6B7280] border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-3 py-1.5 font-medium">Login</th>
                  <th className="px-3 py-1.5 font-medium">Nome do vendedor</th>
                  <th className="px-3 py-1.5 font-medium">Coordenador</th>
                  <th className="px-3 py-1.5 font-medium">Origem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {dataset.loginLookup.slice(0, 150).map((l) => (
                  <tr key={l.loginKey}>
                    <td className="px-3 py-1.5 font-mono text-[#202124]">{l.login}</td>
                    <td className="px-3 py-1.5 text-[#374151]">{l.nomeVendedor}</td>
                    <td className="px-3 py-1.5 text-[#6B7280]">{l.coordenador || '—'}</td>
                    <td className="px-3 py-1.5 text-[#6B7280]">{l.sourceSheet}</td>
                  </tr>
                ))}
                {dataset.loginLookup.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-[#6B7280]">
                      Nenhum par LOGIN→VENDEDOR identificado automaticamente nas abas AUX / EQUIPE ABC. Adicione manualmente acima se necessário.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confrontation Table */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
              <tr>
                <th className="px-4 py-2.5 font-medium">CD_IMOVEL</th>
                <th className="px-4 py-2.5 font-medium">Responsável (carteira)</th>
                <th className="px-4 py-2.5 font-medium">Vendedor (login)</th>
                <th className="px-4 py-2.5 font-medium">Login</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Apontamento factual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onSelectRecord(r)} className="hover:bg-[#F9FAFB] cursor-pointer">
                  <td className="px-4 py-2 font-mono font-medium text-[#202124] whitespace-nowrap">{r.cdImovel || '—'}</td>
                  <td className="px-4 py-2 text-[#202124] whitespace-nowrap">{r.executivoResponsavel || 'Sem responsável'}</td>
                  <td className="px-4 py-2 text-[#374151] whitespace-nowrap">{r.vendedorIdentificado || 'Não identificado'}</td>
                  <td className="px-4 py-2 font-mono text-[#6B7280] whitespace-nowrap">{r.cdLoginVendedor || '—'}</td>
                  <td className={`px-4 py-2 whitespace-nowrap ${STATUS_COLOR_MAP[r.status]}`}>{r.status}</td>
                  <td className="px-4 py-2 text-[#6B7280] max-w-[340px] truncate" title={r.statusNote}>{r.statusNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Módulo 4: Central de Conflitos
// ------------------------------------------------------------
export function MduConflictsTab({
  dataset,
  onSelectRecord,
}: {
  dataset: MduDatasetResult;
  onSelectRecord: (rec: MduSaleRecord) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const { kpis } = dataset;

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return dataset.conflicts.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (q) {
        const hay = normalizeText(
          `${r.condominioNome} ${r.cdImovel} ${r.executivoResponsavel} ${r.vendedorIdentificado} ${r.cdLoginVendedor} ${r.nrContrato} ${r.nmCanalVendaGrupo} ${r.status}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dataset.conflicts, search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Vendas fora da carteira', val: kpis.vendasForaCarteira, color: 'text-[#E60000]' },
          { label: 'Imóveis envolvidos', val: kpis.imoveisEmConflito, color: 'text-[#202124]' },
          { label: 'Executivos envolvidos', val: kpis.executivosEnvolvidosConflito, color: 'text-[#202124]' },
          { label: 'Logins não identificados', val: kpis.loginsNaoIdentificados, color: 'text-[#7C3AED]' },
          { label: 'Imóveis vagos', val: kpis.imoveisVagosConflito, color: 'text-[#B45309]' },
          { label: 'Ocorrências pendentes', val: kpis.ocorrenciasPendentes, color: 'text-[#B91C1C]' },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
            <div className="text-[11px] text-[#6B7280] leading-tight">{c.label}</div>
            <div className={`mt-1.5 font-mono text-[22px] font-semibold tabular-nums ${c.color}`}>
              {formatNumber(c.val)}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E5E7EB] bg-white p-3.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar condomínio, CD_IMOVEL, responsável, vendedor, login ou contrato..."
            className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-9 pr-3 text-[13px]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[12px] cursor-pointer"
        >
          <option value="">Todos os status de conflito</option>
          {MDU_STATUS_LIST.filter((s) => s !== 'VENDA REGULAR').map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">CONDOMÍNIO</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">CD_IMOVEL</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">RESPONSÁVEL</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">VENDEDOR</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">LOGIN</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">CONTRATO</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">DATA</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">CANAL</th>
                <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filtered.slice(0, 250).map((r) => (
                <tr key={r.id} onClick={() => onSelectRecord(r)} className="hover:bg-[#F9FAFB] cursor-pointer">
                  <td className="px-3.5 py-2 text-[#202124] max-w-[210px] truncate" title={r.condominioNome || r.endereco}>
                    {r.condominioNome || r.endereco || '—'}
                  </td>
                  <td className="px-3.5 py-2 font-mono font-medium text-[#202124] whitespace-nowrap">{r.cdImovel || '—'}</td>
                  <td className="px-3.5 py-2 text-[#374151] whitespace-nowrap">{r.executivoResponsavel || 'Sem resp.'}</td>
                  <td className="px-3.5 py-2 text-[#202124] whitespace-nowrap">{r.vendedorIdentificado || 'Não ident.'}</td>
                  <td className="px-3.5 py-2 font-mono text-[#6B7280] whitespace-nowrap">{r.cdLoginVendedor || '—'}</td>
                  <td className="px-3.5 py-2 font-mono text-[#374151] whitespace-nowrap">{r.nrContrato || '—'}</td>
                  <td className="px-3.5 py-2 font-mono text-[#6B7280] whitespace-nowrap">{r.dtVendaDisplay || '—'}</td>
                  <td className="px-3.5 py-2 text-[#6B7280] whitespace-nowrap">{r.nmCanalVendaGrupo || '—'}</td>
                  <td className={`px-3.5 py-2 whitespace-nowrap ${STATUS_COLOR_MAP[r.status]}`}>{r.status}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[13px] text-[#6B7280]">
                    Nenhuma ocorrência encontrada para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
