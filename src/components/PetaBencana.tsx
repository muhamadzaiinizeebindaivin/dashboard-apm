import { useEffect } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MapContainer, Marker, CircleMarker, Popup, useMap, useMapEvents } from 'react-leaflet'
import { LapisanAsasPeta } from './LapisanAsasPeta'
import L from 'leaflet'
import { Construction } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import MarkerClusterGroup from 'react-leaflet-cluster'
import { NEGERI_PUSAT } from '../lib/negeriVisual'
import { formatTarikh, ikonKategori, nomborRingkas, warnaSelamat } from '../lib/titikBencana'
import { TREND_LABEL } from '../lib/laporanBencana'
import type { DataTerkini, KategoriBencana, TitikBencana } from '../lib/titikBencana'

export type PpsPeta = {
  id: string
  nama: string
  nama_bencana: string
  negeri: string
  daerah: string | null
  latitude: number
  longitude: number
  status: string
  jumlah_mangsa: number
}

export type ParasPeta = {
  id: string
  negeri: string
  latitude: number
  longitude: number
  nama: string | null
  pangkat: string | null
  keadaan: string | null
}

// Closed road still in force, from the latest report of its disaster + state
export type JalanPeta = {
  id: number
  nama_bencana: string
  negeri: string
  daerah: string | null
  nama_laluan: string | null
  lokasi: string | null
  laluan_alternatif: string | null
  punca: string | null
  latitude: number
  longitude: number
  mula: string | null
}

// ppsData: registered PPS (master list from Data PPS); optional, so the Bencana tab needs no change
export type Lapisan = { titik: boolean; pps: boolean; paras: boolean; jalan: boolean; ppsData?: boolean }

export type PpsDataPeta = {
  id: string
  nama: string
  negeri: string
  daerah: string | null
  latitude: number
  longitude: number
  kapasiti: number | null
}
export type TindakanTitik = 'kemaskini' | 'lengkapkan' | 'padam'

// Peninsular Malaysia + Sabah/Sarawak/Labuan. Fitting to bounds (rather than a
// fixed centre + zoom) makes the default view adapt to the map's width.
const BATAS_MALAYSIA: L.LatLngBoundsExpression = [
  [0.85, 99.6],
  [7.4, 119.3],
]

// Quick zoom buttons of the Laman Utama: the whole country, or one half of it
export type Kawasan = 'semua' | 'semenanjung' | 'borneo'
const BATAS_KAWASAN: Record<Kawasan, L.LatLngBoundsExpression> = {
  semua: BATAS_MALAYSIA,
  semenanjung: [
    [1.2, 99.6],
    [6.8, 104.6],
  ],
  borneo: [
    [0.85, 109.5],
    [7.4, 119.3],
  ],
}

// Closed-road marker: orange rounded square, distinct from the round PPS/PARAS dots
const IKON_JALAN = L.divIcon({
  className: '',
  html: `<div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:7px;background:#ea580c;border:2px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,.35)">${renderToStaticMarkup(
    <Construction size={14} color="#ffffff" strokeWidth={2.25} />,
  )}</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
  popupAnchor: [0, -13],
})

// One DivIcon per (category, colour, icon), built once — the Lucide icon is
// rendered to static SVG so the marker matches the rest of the UI.
const cacheIkon = new Map<string, L.DivIcon>()

// `bil` = current number of victims, shown as a small badge on the marker
function ikonTitik(k?: KategoriBencana, bil?: number): L.DivIcon {
  const warna = warnaSelamat(k?.warna)
  const lencana = bil && bil > 0 ? nomborRingkas(bil) : ''
  const kunci = `${k?.key}|${warna}|${k?.ikon}|${lencana}`
  const sedia = cacheIkon.get(kunci)
  if (sedia) return sedia

  const Ikon = ikonKategori(k?.ikon)
  const svg = renderToStaticMarkup(<Ikon size={16} color="#ffffff" strokeWidth={2.25} />)
  const htmlLencana = lencana
    ? `<span style="position:absolute;top:-8px;right:-12px;min-width:20px;height:18px;padding:0 5px;border-radius:9999px;background:#111827;color:#fff;border:2px solid #fff;font:700 10px/14px system-ui,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(15,23,42,.35)">${lencana}</span>`
    : ''
  const ikon = L.divIcon({
    className: '',
    // Outer box: the ripple ring (category colour) pulses behind the solid round icon
    html: `<div style="position:relative;width:32px;height:32px"><span class="titik-denyut" style="background:${warna}"></span><div style="position:relative;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:${warna};border:2px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,.35)">${svg}${htmlLencana}</div></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  })
  cacheIkon.set(kunci, ikon)
  return ikon
}

// Lets each bencana marker carry its victim count, so a cluster bubble can sum it
declare module 'leaflet' {
  interface MarkerOptions {
    mangsa?: number
  }
}

// Cluster bubble (zoomed out): neutral circle with the number of bencana,
// plus the group's total victims as a small badge (same style as single markers)
// Only what we use from the cluster object (avoids depending on @types/leaflet.markercluster)
type Kelompok = { getChildCount(): number; getAllChildMarkers(): L.Marker[] }

function ikonKelompok(kelompok: Kelompok): L.DivIcon {
  const bil = kelompok.getChildCount()
  const mangsa = kelompok.getAllChildMarkers().reduce((s, m) => s + (m.options.mangsa ?? 0), 0)
  const saiz = bil < 10 ? 36 : bil < 50 ? 42 : 48
  const htmlLencana =
    mangsa > 0
      ? `<span style="position:absolute;top:-8px;right:-12px;min-width:20px;height:18px;padding:0 5px;border-radius:9999px;background:#111827;color:#fff;border:2px solid #fff;font:700 10px/14px system-ui,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(15,23,42,.35)">${nomborRingkas(mangsa)}</span>`
      : ''
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:${saiz}px;height:${saiz}px;border-radius:9999px;background:#475569;border:3px solid #fff;box-shadow:0 0 0 5px rgba(71,85,105,.25),0 2px 8px rgba(15,23,42,.35);color:#fff;font:700 13px/1 system-ui,sans-serif">${bil}${htmlLencana}</div>`,
    iconSize: [saiz, saiz],
    iconAnchor: [saiz / 2, saiz / 2],
  })
}

function Fokus({ negeri }: { negeri: string }) {
  const map = useMap()
  useEffect(() => {
    const s = negeri ? NEGERI_PUSAT[negeri] : undefined
    if (s) map.flyTo(s.pusat, s.zoom, { duration: 0.8 })
    else map.flyToBounds(BATAS_MALAYSIA, { padding: [20, 20], duration: 0.8 })
  }, [negeri, map])
  return null
}

function FokusKawasan({ kawasan }: { kawasan: Kawasan | null }) {
  const map = useMap()
  useEffect(() => {
    // null = nothing chosen yet: keep the initial fit
    if (kawasan) map.flyToBounds(BATAS_KAWASAN[kawasan], { padding: [4, 4], duration: 0.6 })
  }, [kawasan, map])
  return null
}

function KlikLetak({ aktif, onLetak }: { aktif: boolean; onLetak: (lat: number, lng: number) => void }) {
  const map = useMapEvents({
    click(e) {
      if (aktif) onLetak(e.latlng.lat, e.latlng.lng)
    },
  })
  useEffect(() => {
    map.getContainer().style.cursor = aktif ? 'crosshair' : ''
  }, [aktif, map])
  return null
}

function BetulkanSaiz({ refit }: { refit: boolean }) {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer()
    // Until the user moves the map, keep all of Malaysia fitted when the box changes size
    // (it can be narrower while the page loads). Skipped when a state is focused.
    let disentuh = false
    const sentuh = () => {
      disentuh = true
    }
    el.addEventListener('pointerdown', sentuh)
    el.addEventListener('wheel', sentuh)
    const observer = new ResizeObserver(() => {
      map.invalidateSize()
      if (refit && !disentuh) map.fitBounds(BATAS_MALAYSIA, { padding: [4, 4], animate: false })
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      el.removeEventListener('pointerdown', sentuh)
      el.removeEventListener('wheel', sentuh)
    }
  }, [map, refit])
  return null
}

type PopupTitikProps = {
  t: TitikBencana
  k?: KategoriBencana
  terkini?: DataTerkini
  onTindakan?: (t: TitikBencana, jenis: TindakanTitik) => void // absent = display only (Laman Utama)
}

function KandunganPopupTitik({ t, k, terkini, onTindakan }: PopupTitikProps) {
  const map = useMap()
  const klik = (jenis: TindakanTitik) => {
    map.closePopup()
    onTindakan?.(t, jenis)
  }
  const angka = (n: number | null) => (n == null ? '—' : n)
  // No area typed (point without a Laporan Awal): use the district of its PPS
  const daerah = t.daerah || terkini?.daerah || null

  return (
    <div className="w-60 space-y-2 text-sm">
      <div>
        <div className="font-semibold" style={{ color: warnaSelamat(k?.warna) }}>
          {k?.label ?? t.kategori}
        </div>
        <div className="text-neutral-800">{t.lokasi || daerah || 'Tiada nama kawasan'}</div>
        <div className="text-xs text-neutral-500">{[t.lokasi ? daerah : null, t.negeri].filter(Boolean).join(', ')}</div>
      </div>

      {terkini ? (
        // Live figures from the Laporan Semasa (open PPS of this disaster)
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
            <span>Data terkini{terkini.seluruhBencana && ' (seluruh bencana)'}</span>
            {terkini.trend && TREND_LABEL[terkini.trend] && (
              <span className={`rounded-full px-2 py-0.5 normal-case ${TREND_LABEL[terkini.trend].className}`}>
                {TREND_LABEL[terkini.trend].label}
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 text-center text-xs">
            <div className="rounded-md bg-emerald-50 py-1">
              <div className="font-semibold text-neutral-800">{terkini.mangsa}</div>
              <div className="text-neutral-500">Mangsa</div>
            </div>
            <div className="rounded-md bg-emerald-50 py-1">
              <div className="font-semibold text-neutral-800">{terkini.keluarga}</div>
              <div className="text-neutral-500">KIR</div>
            </div>
            <div className="rounded-md bg-emerald-50 py-1">
              <div className="font-semibold text-neutral-800">{terkini.ppsDibuka}</div>
              <div className="text-neutral-500">PPS dibuka</div>
            </div>
          </div>
          {terkini.rumahTerjejas != null && (
            <div className="text-xs text-neutral-600">Rumah terjejas: {terkini.rumahTerjejas}</div>
          )}
          <div className="text-xs text-neutral-400">
            {terkini.laporanTerakhir
              ? `Laporan Semasa terakhir: ${formatTarikh(terkini.laporanTerakhir)}`
              : 'Belum ada Laporan Semasa'}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1 text-center text-xs">
            <div className="rounded-md bg-neutral-100 py-1">
              <div className="font-semibold text-neutral-800">{angka(t.jumlah_mangsa)}</div>
              <div className="text-neutral-500">Mangsa</div>
            </div>
            <div className="rounded-md bg-neutral-100 py-1">
              <div className="font-semibold text-neutral-800">{angka(t.jumlah_kir)}</div>
              <div className="text-neutral-500">KIR</div>
            </div>
            <div className="rounded-md bg-neutral-100 py-1">
              <div className="font-semibold text-neutral-800">{angka(t.jumlah_rumah_terjejas)}</div>
              <div className="text-neutral-500">Rumah</div>
            </div>
          </div>
          {t.nama_bencana && <div className="text-xs text-neutral-400">Belum ada Laporan Semasa</div>}
        </>
      )}

      {t.pps && !terkini && <div className="text-xs text-neutral-600">PPS: {t.pps}</div>}
      {t.catatan && <div className="text-xs italic text-neutral-500">{t.catatan}</div>}
      <div className="text-xs text-neutral-400">Mula: {formatTarikh(t.tarikh_mula)}</div>

      {onTindakan && (
      <div className="flex gap-1.5 border-t border-neutral-100 pt-2">
        <button
          onClick={() => klik('kemaskini')}
          className="flex-1 rounded-md border border-neutral-200 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
        >
          Kemaskini
        </button>
        <button
          onClick={() => klik('lengkapkan')}
          className="flex-1 rounded-md bg-emerald-700 py-1 text-xs font-medium text-white hover:bg-emerald-800"
        >
          Lengkapkan
        </button>
        <button
          onClick={() => klik('padam')}
          className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
        >
          Padam
        </button>
      </div>
      )}
    </div>
  )
}

type PetaBencanaProps = {
  titik: TitikBencana[]
  terkini: Record<string, DataTerkini> // live figures per point id
  kategori: Record<string, KategoriBencana>
  pps: PpsPeta[]
  paras: ParasPeta[]
  jalan: JalanPeta[]
  lapisan: Lapisan
  ppsData?: PpsDataPeta[] // shown when lapisan.ppsData is on
  negeriFokus: string
  // Editing (Bencana tab). Left out on the Laman Utama, where the map is display only.
  meletak?: boolean
  onLetak?: (lat: number, lng: number) => void
  onTindakan?: (t: TitikBencana, jenis: TindakanTitik) => void
  zoomRoda?: boolean // mouse-wheel zoom; off on the Laman Utama so scrolling the page isn't captured
  kawasan?: Kawasan | null // Laman Utama quick zoom (whole country / one half)
}

export function PetaBencana({
  titik,
  terkini,
  kategori,
  pps,
  paras,
  jalan,
  lapisan,
  ppsData = [],
  negeriFokus,
  meletak = false,
  onLetak,
  onTindakan,
  zoomRoda = true,
  kawasan = null,
}: PetaBencanaProps) {
  return (
    <MapContainer
      bounds={BATAS_MALAYSIA}
      boundsOptions={{ padding: [4, 4] }}
      zoomSnap={0.1}
      scrollWheelZoom={zoomRoda}
      preferCanvas
      className="h-full w-full"
    >
      <LapisanAsasPeta bawah />
      <BetulkanSaiz refit={!negeriFokus} />
      <Fokus negeri={negeriFokus} />
      <FokusKawasan kawasan={kawasan} />
      {onLetak && <KlikLetak aktif={meletak} onLetak={onLetak} />}

      {lapisan.ppsData &&
        ppsData.map((p) => (
          <CircleMarker
            key={`pps-data-${p.id}`}
            center={[p.latitude, p.longitude]}
            radius={5}
            pathOptions={{ color: '#ffffff', weight: 1.5, fillColor: '#0ea5e9', fillOpacity: 0.95 }}
          >
            <Popup>
              <div className="space-y-0.5 text-sm">
                <div className="font-semibold text-neutral-900">{p.nama}</div>
                <div className="text-xs text-neutral-500">{[p.daerah, p.negeri].filter(Boolean).join(', ')}</div>
                <div className="text-xs text-neutral-600">
                  Kapasiti: {p.kapasiti != null ? p.kapasiti.toLocaleString('ms-MY') : '—'}
                </div>
                <div className="text-xs font-medium text-sky-700">PPS berdaftar</div>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {lapisan.pps &&
        pps.map((p) => (
          <CircleMarker
            key={`pps-${p.id}`}
            center={[p.latitude, p.longitude]}
            radius={7}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: p.status === 'cadangan_tutup' ? '#f59e0b' : '#16a34a',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div className="space-y-0.5 text-sm">
                <div className="font-semibold text-neutral-900">{p.nama}</div>
                <div className="text-xs text-neutral-500">{[p.daerah, p.negeri].filter(Boolean).join(', ')}</div>
                <div className="text-xs text-neutral-600">
                  {p.nama_bencana} · {p.jumlah_mangsa} mangsa
                </div>
                <div className={`text-xs font-medium ${p.status === 'cadangan_tutup' ? 'text-amber-600' : 'text-emerald-700'}`}>
                  {p.status === 'cadangan_tutup' ? 'Cadangan Tutup' : 'Dibuka'}
                </div>
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {lapisan.paras &&
        paras.map((p) => (
          <CircleMarker
            key={`paras-${p.id}`}
            center={[p.latitude, p.longitude]}
            radius={6}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: p.keadaan === 'kecemasan' ? '#dc2626' : p.keadaan === 'rehat' ? '#f59e0b' : '#2563eb',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div className="space-y-0.5 text-sm">
                <div className="font-semibold text-neutral-900">
                  {[p.pangkat, p.nama].filter(Boolean).join(' ') || 'Petugas PARAS'}
                </div>
                <div className="text-xs text-neutral-500">PARAS · {p.negeri}</div>
                {p.keadaan && p.keadaan !== 'biasa' && (
                  <div className={`text-xs font-semibold ${p.keadaan === 'kecemasan' ? 'text-red-600' : 'text-amber-600'}`}>
                    {p.keadaan === 'kecemasan' ? 'KECEMASAN' : 'REHAT'}
                  </div>
                )}
              </div>
            </Popup>
          </CircleMarker>
        ))}

      {lapisan.jalan &&
        jalan.map((j) => (
          <Marker key={`jalan-${j.id}`} position={[j.latitude, j.longitude]} icon={IKON_JALAN}>
            <Popup>
              <div className="space-y-0.5 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-orange-600">Jalan Ditutup</div>
                <div className="font-semibold text-neutral-900">
                  {[j.nama_laluan, j.lokasi].filter(Boolean).join(' · ') || 'Jalan'}
                </div>
                <div className="text-xs text-neutral-500">{[j.daerah, j.negeri].filter(Boolean).join(', ')}</div>
                {j.laluan_alternatif && (
                  <div className="text-xs text-neutral-600">Alternatif: {j.laluan_alternatif}</div>
                )}
                {j.punca && <div className="text-xs text-neutral-600">{j.punca}</div>}
                <div className="text-xs text-neutral-500">
                  {j.nama_bencana}
                  {j.mula && ` · sejak ${formatTarikh(j.mula)}`}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

      {lapisan.titik && (
        <MarkerClusterGroup
          chunkedLoading
          iconCreateFunction={ikonKelompok}
          // Group widely when zoomed out; at district level only near-identical points still merge
          maxClusterRadius={(zoom: number) => (zoom >= 11 ? 25 : 60)}
          showCoverageOnHover={false}
          spiderfyOnMaxZoom
        >
          {titik.map((t) => {
            const mangsa = terkini[t.id]?.mangsa ?? t.jumlah_mangsa ?? undefined
            return (
              // mangsa in the key: remounts the marker when the figure changes, so the cluster total refreshes
              <Marker
                key={`${t.id}-${mangsa ?? 0}`}
                position={[t.latitude, t.longitude]}
                icon={ikonTitik(kategori[t.kategori], mangsa)}
                mangsa={mangsa ?? 0}
              >
                <Popup>
                  <KandunganPopupTitik t={t} k={kategori[t.kategori]} terkini={terkini[t.id]} onTindakan={onTindakan} />
                </Popup>
              </Marker>
            )
          })}
        </MarkerClusterGroup>
      )}
    </MapContainer>
  )
}