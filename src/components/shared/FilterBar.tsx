import { RotateCcw, Search } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { formatNumber } from '../../utils/formatters';

interface FilterBarProps {
  showStatusFilter?: boolean;
  showRegionalFilter?: boolean;
  resultCount?: number;
}

export function FilterBar({
  showStatusFilter = true,
  showRegionalFilter = false,
  resultCount,
}: FilterBarProps) {
  const { filters, setFilters, resetFilters, filterOptions } = useTerritory();

  const hasActiveFilter = Boolean(
    filters.search ||
      filters.cidade ||
      filters.uf ||
      filters.executivo ||
      filters.coordenador ||
      filters.carteira ||
      filters.regional ||
      filters.statusFilter
  );

  return (
    <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            placeholder="Buscar código, endereço, cidade ou executivo..."
            className="h-9 w-full rounded-md border border-[#E5E7EB] bg-[#F5F6F8] pl-9 pr-3 text-[13px] text-[#202124] placeholder:text-[#6B7280] focus:border-[#E60000] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={filters.cidade}
          onChange={(e) => setFilters((f) => ({ ...f, cidade: e.target.value }))}
          aria-label="Filtrar por cidade"
          className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none cursor-pointer"
        >
          <option value="">Todas as cidades</option>
          {filterOptions.cidades.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={filters.executivo}
          onChange={(e) => setFilters((f) => ({ ...f, executivo: e.target.value }))}
          aria-label="Filtrar por executivo"
          className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none cursor-pointer"
        >
          <option value="">Todos os executivos</option>
          <option value="__SEM_RESPONSAVEL__">Sem responsável</option>
          {filterOptions.executivos.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>

        <select
          value={filters.carteira}
          onChange={(e) => setFilters((f) => ({ ...f, carteira: e.target.value }))}
          aria-label="Filtrar por carteira"
          className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none cursor-pointer"
        >
          <option value="">Todas as carteiras</option>
          {filterOptions.carteiras.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {showStatusFilter ? (
          <select
            value={filters.statusFilter}
            onChange={(e) => setFilters((f) => ({ ...f, statusFilter: e.target.value }))}
            aria-label="Filtrar por situação"
            className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="">Todas as situações</option>
            <option value="vago">Vagos</option>
            <option value="sem_responsavel">Sem responsável</option>
            <option value="divergente">Com divergências</option>
            <option value="duplicado">Códigos duplicados</option>
            <option value="com_coordenada">Com coordenadas</option>
            <option value="sem_coordenada">Sem coordenadas</option>
          </select>
        ) : showRegionalFilter && filterOptions.regionais.length > 0 ? (
          <select
            value={filters.regional}
            onChange={(e) => setFilters((f) => ({ ...f, regional: e.target.value }))}
            aria-label="Filtrar por regional"
            className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="">Todas as regionais</option>
            {filterOptions.regionais.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={filters.uf}
            onChange={(e) => setFilters((f) => ({ ...f, uf: e.target.value }))}
            aria-label="Filtrar por UF"
            className="h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 text-[13px] text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="">Todas as UFs</option>
            {filterOptions.ufs.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        )}
      </div>

      {(hasActiveFilter || resultCount !== undefined) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2.5 text-[12px] text-[#6B7280]">
          <div className="tabular-nums">
            {resultCount !== undefined ? (
              <span>
                <strong className="font-semibold text-[#202124]">
                  {formatNumber(resultCount)}
                </strong>{' '}
                {resultCount === 1 ? 'registro exibido' : 'registros exibidos'}
              </span>
            ) : null}
          </div>
          {hasActiveFilter && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 font-medium text-[#E60000] hover:text-[#B80000] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}
