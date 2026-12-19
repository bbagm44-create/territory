import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  GitCompareArrows,
  LayoutDashboard,
  MapPin,
  ShieldAlert,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ModuleId } from '../../types/territory';
import { useTerritory } from '../../context/TerritoryContext';
import { formatNumber } from '../../utils/formatters';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Análise Executiva',
    items: [
      { id: 'dashboard', label: 'Dashboard Executivo', icon: LayoutDashboard },
      { id: 'movimentacoes', label: 'Central de Movimentação', icon: ArrowLeftRight },
      { id: 'performance', label: 'Performance Comercial', icon: TrendingUp },
      { id: 'mdu', label: 'MDU — Auditoria de Vendas', icon: ShieldAlert },
      { id: 'territorial', label: 'Inteligência Territorial', icon: BarChart3 },
      { id: 'mapa', label: 'Mapa de Endereços', icon: MapPin },
    ],
  },
  {
    title: 'Operação Comercial',
    items: [
      { id: 'carteiras', label: 'Gestão de Carteiras', icon: Briefcase },
      { id: 'executivos', label: 'Executivos', icon: Users },
      { id: 'imoveis', label: 'Distribuição de Imóveis', icon: Building2 },
    ],
  },
  {
    title: 'Governança & Dados',
    items: [
      { id: 'comparativo', label: 'Comparativo Mensal', icon: GitCompareArrows },
      { id: 'auditoria', label: 'Auditoria de Movimentações', icon: ClipboardCheck },
      { id: 'relatorios', label: 'Relatórios', icon: FileSpreadsheet },
      { id: 'importacao', label: 'Importação de Bases', icon: Upload },
    ],
  },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { activeModule, setActiveModule, batches, activeBatch, closeExecutiveProfile } = useTerritory();

  const handleSelect = (id: ModuleId) => {
    setActiveModule(id);
    if (id !== 'executivos') {
      closeExecutiveProfile();
    }
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E5E7EB]">
      {/* Brand mark */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-[#E5E7EB] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E60000] text-white shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="10" cy="14" r="6" stroke="currentColor" strokeWidth="2.8" />
              <line x1="16" y1="4" x2="16" y2="9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="19" y1="7" x2="22" y2="5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="19" y1="12" x2="23" y2="12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-[14px] font-bold tracking-tight text-[#202124] truncate">
              Claro
            </div>
            <div className="text-[11px] font-medium text-[#6B7280] truncate">
              Territory Intelligence
            </div>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1.5 text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#202124]"
          aria-label="Fechar menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Menu principal">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wide text-[#6B7280]">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#FEF2F2] text-[#E60000] font-semibold'
                        : 'text-[#374151] hover:bg-[#F5F6F8] hover:text-[#202124] font-medium'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#E60000]' : 'text-[#6B7280]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Active Period Summary Footer */}
      <div className="border-t border-[#E5E7EB] p-4 shrink-0">
        {activeBatch ? (
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-[#6B7280]">Base ativa</div>
            <div className="text-[13px] font-semibold text-[#202124] truncate">
              {activeBatch.periodLabel}
            </div>
            <div className="text-[11px] text-[#6B7280] font-mono tabular-nums">
              {formatNumber(activeBatch.totalProcessedRows)} reg. · {batches.length}{' '}
              {batches.length === 1 ? 'período' : 'períodos'}
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="text-[12px] font-medium text-[#202124]">Nenhuma base carregada</div>
            <div className="text-[11px] text-[#6B7280]">
              Importe outubro.xlsx e novembro.xlsx para iniciar.
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
