import { Menu, Upload } from 'lucide-react';
import { ModuleId } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';

const MODULE_TITLES: Record<ModuleId, string> = {
  dashboard: 'Dashboard Executivo',
  movimentacoes: 'Central de Movimentação de Endereços',
  performance: 'Análise de Performance Comercial',
  territorial: 'Inteligência Territorial',
  mapa: 'Mapa de Endereços',
  carteiras: 'Gestão de Carteiras',
  executivos: 'Executivos',
  imoveis: 'Distribuição de Imóveis',
  comparativo: 'Comparativo Mensal',
  auditoria: 'Auditoria de Movimentações',
  relatorios: 'Relatórios',
  importacao: 'Importação de Bases',
};

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
}

export function TopHeader({ onOpenMobileMenu }: TopHeaderProps) {
  const {
    activeModule,
    setActiveModule,
    batches,
    activeBatchId,
    setActiveBatchId,
  } = useTerritory();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white px-4 sm:px-6 lg:px-8">
      {/* Left: mobile menu + current module title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-md p-2 text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#202124] shrink-0"
          aria-label="Abrir menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-[16px] sm:text-[18px] font-semibold tracking-tight text-[#202124] truncate">
          {MODULE_TITLES[activeModule]}
        </h1>
      </div>

      {/* Right: active period selector + primary import CTA */}
      <div className="flex items-center gap-3 shrink-0">
        {batches.length > 0 && (
          <select
            value={activeBatchId ?? ''}
            onChange={(e) => setActiveBatchId(e.target.value)}
            aria-label="Selecionar período ativo"
            className="hidden sm:block h-9 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-3 text-[13px] font-medium text-[#202124] focus:border-[#E60000] focus:bg-white focus:outline-none max-w-[200px] truncate cursor-pointer"
          >
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.periodLabel}
              </option>
            ))}
          </select>
        )}
        <button
          onClick={() => setActiveModule('importacao')}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-[#E60000] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#B80000] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Importar Base</span>
          <span className="sm:hidden">Importar</span>
        </button>
      </div>
    </header>
  );
}
