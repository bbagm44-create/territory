import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import { Globe, Layers, MapPin, MapPinOff, Square } from 'lucide-react';
import { useTerritory } from '../../context/TerritoryContext';
import { EmptyDataState } from '../shared/EmptyDataState';
import { FilterBar } from '../shared/FilterBar';
import { formatNumber } from '../../utils/formatters';

type MapMode = 'cluster' | 'concentration';

export function MapModule() {
  const {
    batches,
    filteredRecords,
    openRecordDrawer,
    geocoding,
    startGeocoding,
    cancelGeocoding,
  } = useTerritory();

  const [mode, setMode] = useState<MapMode>('cluster');
  const [showMissingPanel, setShowMissingPanel] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const mappedRecords = useMemo(
    () =>
      filteredRecords.filter(
        (r) => r.hasCoordinates && r.latitude !== null && r.longitude !== null
      ),
    [filteredRecords]
  );

  const unmappedRecords = useMemo(
    () => filteredRecords.filter((r) => !r.hasCoordinates),
    [filteredRecords]
  );

  const unmappedUniqueAddresses = useMemo(() => {
    const s = new Set<string>();
    for (const r of unmappedRecords) {
      if (r.canonicalAddress) s.add(r.canonicalAddress);
    }
    return s.size;
  }, [unmappedRecords]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-14.235, -51.925],
      zoom: 4,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [batches.length]);

  // Render markers or concentration circles when filtered data or mode changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (mappedRecords.length === 0) return;

    const bounds: Array<[number, number]> = [];

    if (mode === 'cluster') {
      const clusterGroup = L.markerClusterGroup({
        chunkedLoading: true,
        showCoverageOnHover: false,
        maxClusterRadius: 48,
      });

      for (const rec of mappedRecords) {
        const lat = rec.latitude!;
        const lng = rec.longitude!;
        bounds.push([lat, lng]);

        const pinColor = rec.isUnassigned ? '#D97706' : rec.hasDivergence ? '#B91C1C' : '#E60000';
        const icon = L.divIcon({
          className: '',
          html: `<div class="claro-map-pin" style="width:14px;height:14px;background:${pinColor};"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });

        const marker = L.marker([lat, lng], { icon });

        const popupEl = document.createElement('div');
        popupEl.style.padding = '12px 14px';
        popupEl.style.fontSize = '12px';
        popupEl.style.lineHeight = '1.45';
        popupEl.style.color = '#202124';

        const code = document.createElement('div');
        code.style.fontFamily = 'IBM Plex Mono, monospace';
        code.style.fontWeight = '600';
        code.style.fontSize = '13px';
        code.textContent = rec.codigoImovel || '(sem código)';
        popupEl.appendChild(code);

        const addr = document.createElement('div');
        addr.style.color = '#4B5563';
        addr.style.marginTop = '3px';
        addr.textContent = rec.enderecoCompleto || 'Endereço não informado';
        popupEl.appendChild(addr);

        const meta = document.createElement('div');
        meta.style.marginTop = '8px';
        meta.style.paddingTop = '8px';
        meta.style.borderTop = '1px solid #F3F4F6';
        meta.style.color = '#374151';
        meta.innerHTML = '';

        const execLine = document.createElement('div');
        execLine.textContent = `Executivo: ${rec.executivo || 'Sem responsável'}`;
        meta.appendChild(execLine);

        const cartLine = document.createElement('div');
        cartLine.textContent = `Carteira: ${rec.carteira || '—'}`;
        meta.appendChild(cartLine);

        const srcLine = document.createElement('div');
        srcLine.style.color = '#6B7280';
        srcLine.style.fontSize = '11px';
        srcLine.style.marginTop = '3px';
        srcLine.textContent =
          rec.coordSource === 'file' ? 'Coord.: planilha original' : 'Coord.: OpenStreetMap Nominatim';
        meta.appendChild(srcLine);

        popupEl.appendChild(meta);

        const btn = document.createElement('button');
        btn.textContent = 'Abrir ficha completa';
        btn.style.marginTop = '10px';
        btn.style.width = '100%';
        btn.style.padding = '6px 10px';
        btn.style.background = '#E60000';
        btn.style.color = '#FFFFFF';
        btn.style.border = 'none';
        btn.style.borderRadius = '6px';
        btn.style.fontWeight = '500';
        btn.style.cursor = 'pointer';
        btn.addEventListener('click', () => openRecordDrawer(rec));
        popupEl.appendChild(btn);

        marker.bindPopup(popupEl);
        clusterGroup.addLayer(marker);
      }

      group.addLayer(clusterGroup);
    } else {
      // Concentration mode: group nearby coordinates into ~1.1km cells (2 decimals)
      const cells = new Map<string, { latSum: number; lngSum: number; count: number; city: string; sample: typeof mappedRecords[0] }>();
      for (const rec of mappedRecords) {
        const lat = rec.latitude!;
        const lng = rec.longitude!;
        bounds.push([lat, lng]);
        const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
        const curr = cells.get(key) ?? { latSum: 0, lngSum: 0, count: 0, city: rec.cidade, sample: rec };
        curr.latSum += lat;
        curr.lngSum += lng;
        curr.count++;
        cells.set(key, curr);
      }

      for (const cell of cells.values()) {
        const centerLat = cell.latSum / cell.count;
        const centerLng = cell.lngSum / cell.count;
        const radius = Math.min(48, Math.max(10, 8 + Math.sqrt(cell.count) * 5));

        const circle = L.circleMarker([centerLat, centerLng], {
          radius,
          color: '#E60000',
          weight: 1.5,
          fillColor: '#E60000',
          fillOpacity: 0.28,
        });

        const popupEl = document.createElement('div');
        popupEl.style.padding = '10px 12px';
        popupEl.style.fontSize = '12px';
        const title = document.createElement('div');
        title.style.fontWeight = '600';
        title.textContent = `${cell.city || 'Área concentrada'} — ${cell.count} imóveis`;
        popupEl.appendChild(title);
        const sub = document.createElement('div');
        sub.style.color = '#6B7280';
        sub.style.marginTop = '2px';
        sub.textContent = `Centro aproximado: ${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}`;
        popupEl.appendChild(sub);

        circle.bindPopup(popupEl);
        group.addLayer(circle);
      }
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [mappedRecords, mode, openRecordDrawer]);

  if (batches.length === 0) {
    return <EmptyDataState />;
  }

  return (
    <div className="space-y-4">
      <FilterBar showStatusFilter={false} resultCount={filteredRecords.length} />

      {/* Map stats and controls toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-4 text-[12px]">
          <div className="flex items-center gap-1.5 text-[#202124]">
            <MapPin className="h-4 w-4 text-[#E60000]" />
            <span className="font-mono font-semibold tabular-nums">
              {formatNumber(mappedRecords.length)}
            </span>
            <span className="text-[#6B7280]">geolocalizados</span>
          </div>
          <button
            onClick={() => setShowMissingPanel((s) => !s)}
            className="flex items-center gap-1.5 text-[#B45309] hover:underline cursor-pointer"
          >
            <MapPinOff className="h-4 w-4" />
            <span className="font-mono font-semibold tabular-nums">
              {formatNumber(unmappedRecords.length)}
            </span>
            <span>sem coordenadas</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-md bg-[#F5F6F8] p-0.5 border border-[#E5E7EB]">
            <button
              onClick={() => setMode('cluster')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium cursor-pointer ${
                mode === 'cluster' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              Agrupados
            </button>
            <button
              onClick={() => setMode('concentration')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium cursor-pointer ${
                mode === 'concentration' ? 'bg-white text-[#202124] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Concentração
            </button>
          </div>

          {unmappedUniqueAddresses > 0 && !geocoding.active && (
            <button
              onClick={() => void startGeocoding(unmappedRecords.slice(0, 100))}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#202124] hover:bg-[#F5F6F8] whitespace-nowrap cursor-pointer"
              title="Consulta real no OpenStreetMap Nominatim (lote de até 100 endereços únicos por vez)"
            >
              <Globe className="h-3.5 w-3.5 text-[#E60000]" />
              Geocodificar via OSM ({Math.min(100, unmappedUniqueAddresses)})
            </button>
          )}

          {geocoding.active && (
            <button
              onClick={cancelGeocoding}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#202124] px-3 text-[12px] font-medium text-white hover:bg-black whitespace-nowrap cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
              Parar ({geocoding.completed}/{geocoding.total})
            </button>
          )}
        </div>
      </div>

      {/* Geocoding progress */}
      {geocoding.active && (
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-3.5 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[#202124] truncate">
              Consultando OpenStreetMap Nominatim: {geocoding.currentAddress}
            </span>
            <span className="font-mono text-[#6B7280] tabular-nums shrink-0">
              {geocoding.completed}/{geocoding.total} · {geocoding.found} localizados
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
            <div
              className="h-full bg-[#E60000] transition-all"
              style={{
                width: `${geocoding.total > 0 ? Math.round((geocoding.completed / geocoding.total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Map canvas */}
      <div className="relative overflow-hidden rounded-lg border border-[#E5E7EB] bg-white">
        <div ref={mapContainerRef} className="h-[520px] w-full" />
        {mappedRecords.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/80 p-6 text-center">
            <div className="max-w-md">
              <MapPinOff className="mx-auto h-8 w-8 text-[#6B7280]" />
              <div className="mt-2 text-[15px] font-semibold text-[#202124]">
                Nenhum imóvel com coordenadas disponíveis
              </div>
              <p className="mt-1 text-[13px] text-[#6B7280]">
                Nenhuma coordenada foi inventada. Se sua planilha não possui colunas de latitude e longitude, utilize o botão &ldquo;Geocodificar via OSM&rdquo; acima para consultar os endereços reais no OpenStreetMap Nominatim.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Missing coordinates panel */}
      {(showMissingPanel || mappedRecords.length === 0) && unmappedRecords.length > 0 && (
        <div className="rounded-lg border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-5 py-3.5">
            <div>
              <h2 className="text-[14px] font-semibold text-[#202124]">
                Imóveis sem coordenadas ({formatNumber(unmappedRecords.length)})
              </h2>
              <p className="text-[12px] text-[#6B7280]">
                Exibindo os primeiros 100 registros. Clique em qualquer linha para abrir a ficha detalhada.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Código</th>
                  <th className="px-4 py-2.5 font-medium">Endereço</th>
                  <th className="px-4 py-2.5 font-medium">Cidade / UF</th>
                  <th className="px-4 py-2.5 font-medium">Executivo</th>
                  <th className="px-4 py-2.5 font-medium">Carteira</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {unmappedRecords.slice(0, 100).map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openRecordDrawer(r)}
                    className="hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <td className="px-4 py-2 font-mono font-medium text-[#202124] whitespace-nowrap">
                      {r.codigoImovel || '(sem código)'}
                    </td>
                    <td className="px-4 py-2 text-[#374151]">{r.enderecoCompleto || '—'}</td>
                    <td className="px-4 py-2 text-[#6B7280] whitespace-nowrap">
                      {[r.cidade, r.uf].filter(Boolean).join(' - ') || '—'}
                    </td>
                    <td className="px-4 py-2 text-[#374151] whitespace-nowrap">
                      {r.executivo || 'Sem responsável'}
                    </td>
                    <td className="px-4 py-2 text-[#6B7280] whitespace-nowrap">
                      {r.carteira || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
