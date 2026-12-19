import { useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { TerritoryProvider, useTerritory } from './context/TerritoryContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { PropertyDrawer } from './components/shared/PropertyDrawer';
import { ExecutiveReportModal } from './components/shared/ExecutiveReportModal';
import { DashboardModule } from './components/modules/DashboardModule';
import { MovementCenterModule } from './components/modules/MovementCenterModule';
import { CommercialPerformanceModule } from './components/modules/CommercialPerformanceModule';
import { MduModule } from './components/modules/MduModule';
import { TerritorialModule } from './components/modules/TerritorialModule';
import { MapModule } from './components/modules/MapModule';
import { PortfoliosModule } from './components/modules/PortfoliosModule';
import { ExecutivesModule } from './components/modules/ExecutivesModule';
import { PropertiesModule } from './components/modules/PropertiesModule';
import { ComparisonModule } from './components/modules/ComparisonModule';
import { AuditModule } from './components/modules/AuditModule';
import { ReportsModule } from './components/modules/ReportsModule';
import { ImportModule } from './components/modules/ImportModule';

function WorkspaceShell() {
  const {
    activeModule,
    isInitializing,
    lastError,
    clearError,
    lastNotice,
    clearNotice,
  } = useTerritory();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule />;
      case 'movimentacoes':
        return <MovementCenterModule />;
      case 'performance':
        return <CommercialPerformanceModule />;
      case 'mdu':
        return <MduModule />;
      case 'territorial':
        return <TerritorialModule />;
      case 'mapa':
        return <MapModule />;
      case 'carteiras':
        return <PortfoliosModule />;
      case 'executivos':
        return <ExecutivesModule />;
      case 'imoveis':
        return <PropertiesModule />;
      case 'comparativo':
        return <ComparisonModule />;
      case 'auditoria':
        return <AuditModule />;
      case 'relatorios':
        return <ReportsModule />;
      case 'importacao':
        return <ImportModule />;
      default:
        return <DashboardModule />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#202124]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        <TopHeader
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenReportCenter={() => setReportModalOpen(true)}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1600px] w-full mx-auto">
          {lastError && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-900">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-[#E60000] shrink-0" />
                <span>{lastError}</span>
              </div>
              <button
                onClick={clearError}
                className="rounded p-1 text-red-700 hover:bg-red-100 cursor-pointer"
                aria-label="Fechar aviso de erro"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {lastNotice && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>{lastNotice}</span>
              </div>
              <button
                onClick={clearNotice}
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                aria-label="Fechar notificação"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {isInitializing ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg border border-[#E5E7EB] bg-white animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 rounded-lg border border-[#E5E7EB] bg-white animate-pulse" />
            </div>
          ) : (
            renderModule()
          )}
        </main>
      </div>

      <PropertyDrawer />
      <ExecutiveReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <TerritoryProvider>
      <WorkspaceShell />
    </TerritoryProvider>
  );
}
