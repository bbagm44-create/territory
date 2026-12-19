import { useRef, useState } from 'react';
import { FileSpreadsheet, ShieldCheck, Upload } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';

interface EmptyDataStateProps {
  title?: string;
  description?: string;
}

export function EmptyDataState({
  title = 'Importe suas bases Excel para iniciar a análise',
  description = 'Esta plataforma opera exclusivamente com dados reais importados. Envie os arquivos outubro.xlsx, novembro.xlsx ou qualquer planilha mensal (.xlsx, .xls, .csv) para gerar indicadores, mapas, comparativos e auditoria completa.',
}: EmptyDataStateProps) {
  const { importFiles, setActiveModule } = useTerritory();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const imported = await importFiles(files);
    if (imported.length > 0) {
      setActiveModule('importacao');
    }
  };

  return (
    <div className="mx-auto max-w-3xl py-8 sm:py-12">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed bg-white p-8 sm:p-12 text-center transition-colors ${
          dragOver ? 'border-[#E60000] bg-[#FEF2F2]/40' : 'border-[#D1D5DB]'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#E60000]">
          <FileSpreadsheet className="h-6 w-6" />
        </div>
        <h2 className="mt-5 text-[20px] font-semibold tracking-tight text-[#202124] [text-wrap:balance]">
          {title}
        </h2>
        <p className="mx-auto mt-2.5 max-w-xl text-[14px] leading-relaxed text-[#6B7280]">
          {description}
        </p>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-[#E60000] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#B80000] cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Selecionar arquivos Excel / CSV
          </button>
          <button
            onClick={() => setActiveModule('importacao')}
            className="inline-flex h-10 items-center rounded-md border border-[#E5E7EB] bg-white px-5 text-[14px] font-medium text-[#202124] transition-colors hover:bg-[#F5F6F8] cursor-pointer"
          >
            Abrir Central de Importação
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#E5E7EB] pt-6 text-left">
          <div>
            <div className="text-[13px] font-semibold text-[#202124]">Leitura integral</div>
            <p className="mt-1 text-[12px] text-[#6B7280]">
              Processa 100% das abas, linhas e colunas sem descartar campos ou duplicidades.
            </p>
          </div>
          <div>
            <div className="text-[13px] font-semibold text-[#202124]">Cruzamento auditável</div>
            <p className="mt-1 text-[12px] text-[#6B7280]">
              Prioriza COD_IMOVEL e CD_IMOVEL para rastrear movimentações comprovadas.
            </p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#202124]">
              <ShieldCheck className="h-4 w-4 text-[#E60000]" />
              Zero dados fictícios
            </div>
            <p className="mt-1 text-[12px] text-[#6B7280]">
              Dados originais preservados localmente no navegador com relatório de conferência.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
