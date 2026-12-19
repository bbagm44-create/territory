import { AlertTriangle, Building2, Clock, FileSpreadsheet, MapPin, User, X } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';

export function PropertyDrawer() {
  const {
    selectedRecord,
    closeRecordDrawer,
    getRecordHistory,
    openExecutiveProfile,
    setActiveModule,
  } = useTerritory();

  if (!selectedRecord) return null;

  const history = selectedRecord.codigoKey ? getRecordHistory(selectedRecord.codigoKey) : [];
  const rawEntries = Object.entries(selectedRecord.rawValues);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/30"
        onClick={closeRecordDrawer}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl border-l border-[#E5E7EB]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12px] text-[#6B7280]">
              <Building2 className="h-3.5 w-3.5 text-[#E60000]" />
              <span>Ficha do Imóvel</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{selectedRecord.periodLabel}</span>
            </div>
            <h2 className="mt-1 font-mono text-[18px] font-semibold text-[#202124] truncate">
              {selectedRecord.codigoImovel || '(Sem código identificador)'}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#6B7280]">
              {selectedRecord.enderecoCompleto || 'Endereço não informado na base'}
            </p>
          </div>
          <button
            onClick={closeRecordDrawer}
            className="rounded-md p-1.5 text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#202124] shrink-0 cursor-pointer"
            aria-label="Fechar ficha"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Divergences alert */}
          {selectedRecord.hasDivergence && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                Divergências / Ressalvas identificadas
              </div>
              <ul className="mt-1.5 space-y-1 text-[12px] text-amber-800 list-disc pl-5">
                {selectedRecord.divergenceReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Core normalized attributes */}
          <section>
            <h3 className="text-[12px] font-semibold tracking-wide text-[#6B7280] pb-2 border-b border-[#E5E7EB]">
              Dados consolidados
            </h3>
            <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-[13px]">
              <div>
                <dt className="text-[11px] text-[#6B7280]">Executivo responsável</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {selectedRecord.isUnassigned ? (
                    <span className="text-amber-700">Sem responsável</span>
                  ) : (
                    <button
                      onClick={() => {
                        const name = selectedRecord.executivo;
                        closeRecordDrawer();
                        openExecutiveProfile(name);
                      }}
                      className="inline-flex items-center gap-1.5 text-[#E60000] hover:underline cursor-pointer text-left"
                    >
                      <User className="h-3.5 w-3.5 shrink-0" />
                      {selectedRecord.executivo}
                    </button>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Coordenador</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {selectedRecord.coordenador || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Carteira</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {selectedRecord.carteira || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Status / Situação</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {selectedRecord.status || (selectedRecord.isVacant ? 'Vago / Sem responsável' : '—')}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Cidade / UF</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {[selectedRecord.cidade, selectedRecord.uf].filter(Boolean).join(' - ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Bairro / CEP</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {[selectedRecord.bairro, selectedRecord.cep].filter(Boolean).join(' · ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Regional</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {selectedRecord.regional || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#6B7280]">Tipologia</dt>
                <dd className="mt-0.5 font-medium text-[#202124]">
                  {selectedRecord.tipoImovel || '—'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Coordinates */}
          <section>
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-[#6B7280] pb-2 border-b border-[#E5E7EB]">
              <MapPin className="h-3.5 w-3.5" />
              Geolocalização
            </h3>
            <div className="mt-3 text-[13px]">
              {selectedRecord.hasCoordinates ? (
                <div className="space-y-1">
                  <div className="font-mono text-[#202124] tabular-nums">
                    {selectedRecord.latitude?.toFixed(6)}, {selectedRecord.longitude?.toFixed(6)}
                  </div>
                  <div className="text-[12px] text-[#6B7280]">
                    Origem:{' '}
                    {selectedRecord.coordSource === 'file'
                      ? 'Coordenada original da planilha'
                      : 'OpenStreetMap Nominatim (geocodificado sob demanda)'}
                  </div>
                  <button
                    onClick={() => {
                      closeRecordDrawer();
                      setActiveModule('mapa');
                    }}
                    className="mt-1 inline-flex text-[12px] font-medium text-[#E60000] hover:underline cursor-pointer"
                  >
                    Visualizar no Mapa de Endereços
                  </button>
                </div>
              ) : (
                <p className="text-[13px] text-[#6B7280]">
                  Imóvel sem coordenadas geográficas registradas. Nenhuma coordenada foi estimada ou inventada.
                </p>
              )}
            </div>
          </section>

          {/* Provenance */}
          <section>
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-[#6B7280] pb-2 border-b border-[#E5E7EB]">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Rastreabilidade de origem
            </h3>
            <div className="mt-3 grid grid-cols-3 gap-3 text-[12px]">
              <div>
                <div className="text-[#6B7280]">Arquivo</div>
                <div className="mt-0.5 font-medium text-[#202124] break-all">
                  {selectedRecord.sourceFileName}
                </div>
              </div>
              <div>
                <div className="text-[#6B7280]">Aba</div>
                <div className="mt-0.5 font-medium text-[#202124] break-all">
                  {selectedRecord.sheetName}
                </div>
              </div>
              <div>
                <div className="text-[#6B7280]">Linha original</div>
                <div className="mt-0.5 font-mono font-medium text-[#202124] tabular-nums">
                  {selectedRecord.rawRowNumber}
                </div>
              </div>
            </div>
          </section>

          {/* Cross-period history */}
          {history.length > 0 && (
            <section>
              <h3 className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-[#6B7280] pb-2 border-b border-[#E5E7EB]">
                <Clock className="h-3.5 w-3.5" />
                Histórico entre períodos ({history.length})
              </h3>
              <div className="mt-3 divide-y divide-[#F3F4F6] border border-[#E5E7EB] rounded-lg">
                {history.map((h) => (
                  <div key={h.id} className="p-3 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#202124]">{h.periodLabel}</span>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        {h.sheetName} · Linha {h.rawRowNumber}
                      </span>
                    </div>
                    <div className="mt-1 text-[#374151]">
                      Executivo: <strong>{h.executivo || 'Sem responsável'}</strong> · Carteira:{' '}
                      <strong>{h.carteira || '—'}</strong>
                    </div>
                    {h.status && (
                      <div className="mt-0.5 text-[#6B7280]">Status: {h.status}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 100% raw columns preserved */}
          <section>
            <h3 className="text-[12px] font-semibold tracking-wide text-[#6B7280] pb-2 border-b border-[#E5E7EB]">
              Registro bruto original ({rawEntries.length} colunas preservadas)
            </h3>
            <div className="mt-3 overflow-hidden rounded-lg border border-[#E5E7EB]">
              <table className="w-full text-left text-[12px]">
                <tbody className="divide-y divide-[#F3F4F6]">
                  {rawEntries.map(([col, val]) => (
                    <tr key={col} className="hover:bg-[#F9FAFB]">
                      <th className="w-2/5 bg-[#F9FAFB] px-3 py-2 font-mono font-medium text-[#4B5563] break-all align-top">
                        {col}
                      </th>
                      <td className="px-3 py-2 text-[#202124] break-all align-top">
                        {val === null || val === '' ? (
                          <span className="text-[#9CA3AF]">(vazio)</span>
                        ) : (
                          String(val)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
