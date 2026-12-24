import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Users, Tent, Home, MapPin, Activity, FileText, Inbox, ChevronRight, Layers, ShieldAlert, X } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { PetaBencana } from './PetaBencana'
import type { Lapisan, PpsPeta } from './PetaBencana'
import { PanelInsidenTerkini } from './PanelInsidenTerkini'
import { PanelLaporanInsiden } from './PanelLaporanInsiden'
import { useInsidenTerkini } from './JalurInsiden'
import { dataTerkiniTitik, ikonKategori, warnaSelamat } from '../lib/titikBencana'
import { useLaporanTerkini, usePetaAwam, usePpsDataAwam, useTrendMangsa } from '../lib/petaAwam'
import type { PpsAwam, TitikTrend } from '../lib/petaAwam'
import { kumpulanNegeri } from '../lib/kumpulanNegeri'

// Laman Utama dashboard (public page and logged-in home): the Peta Bencana in
// display-only mode with floating figures, and two cards underneath.
// Palette of this page: white glass, blue / navy, orange highlights.
// Editing stays in the Bencana tab.

// Headings and figures: navy in light mode, light blue in dark mode (index.css --warna-navy)
const NAVY = 'var(--warna-navy)'
const BIRU = '#2563eb'
const OREN = '#f97316'


const nombor = (n: number) => n.toLocaleString('ms-MY')

const masaLalu = (iso: string) => {
  const minit = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  if (minit < 1) return 'baru sahaja'
  if (minit < 60) return `${minit} minit lalu`
  const jam = Math.round(minit / 60)
  if (jam < 24) return `${jam} jam lalu`
  return `${Math.round(jam / 24)} hari lalu`
}

const kad = 'rounded-3xl border border-white/70 bg-white/70 p-5 shadow-[0_10px_40px_rgba(11,42,92,0.08)] backdrop-blur-md'

// ---------------------------------------------------------------------------
// Key figure (Bencana aktif, Mangsa…), shown as a card above the map
// ---------------------------------------------------------------------------
// `ke`: page opened by a click (staff only: those pages need a login)
type GelembungProps = { ikon: LucideIcon; nilai: string; label: string; warna: string; ke: string }

function KadAngka({ nilai, label, ke, boleh }: GelembungProps & { boleh: boolean }) {
  const isi = (
    <>
      <div className="min-w-0 sm:flex-1">
        <p className="mb-1 flex h-6 items-center justify-center text-[9px] font-semibold uppercase leading-tight tracking-wide text-neutral-500 sm:block sm:h-auto sm:truncate sm:text-[10px]">
          {label}
        </p>
        <p className="text-base font-bold leading-none tabular-nums sm:text-xl" style={{ color: NAVY }}>
          {nilai}
        </p>
      </div>
      {boleh && <ChevronRight size={15} className="hidden shrink-0 text-neutral-300 sm:block" />}
    </>
  )
  // Phones: number and label stacked, so all 5 fit on one row
  const gaya = `${kad} flex flex-col items-center gap-1.5 !px-1.5 !py-3 text-center sm:flex-row sm:gap-3 sm:!p-4 sm:text-left lg:!py-3`
  return boleh ? (
    <Link
      to={ke}
      title={`Buka ${label}`}
      className={`${gaya} transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-[0_14px_40px_rgba(11,42,92,0.14)]`}
    >
      {isi}
    </Link>
  ) : (
    <div className={gaya}>{isi}</div>
  )
}

// ---------------------------------------------------------------------------
// Card 1: victims over time
// ---------------------------------------------------------------------------
function laluan(titik: [number, number][]) {
  if (titik.length === 0) return ''
  return titik
    .map(([x, y], i) => {
      if (i === 0) return `M ${x} ${y}`
      const [x0, y0] = titik[i - 1]
      const xm = (x0 + x) / 2
      return `C ${xm} ${y0}, ${xm} ${y}, ${x} ${y}`
    })
    .join(' ')
}

function GrafTrend({ data, tempoh }: { data: TitikTrend[]; tempoh: '24j' | '7h' }) {
  const W = 320
  const H = 130
  const atas = 10
  const bawah = H - 18
  const max = Math.max(1, ...data.map((d) => Math.max(d.mangsa, d.keluarga)))
  const x = (i: number) => (data.length <= 1 ? W / 2 : (i / (data.length - 1)) * W)
  const y = (v: number) => bawah - (v / max) * (bawah - atas)

  const titikMangsa = data.map((d, i): [number, number] => [x(i), y(d.mangsa)])
  const titikKeluarga = data.map((d, i): [number, number] => [x(i), y(d.keluarga)])
  const garis = laluan(titikMangsa)
  const kawasan = garis ? `${garis} L ${W} ${bawah} L 0 ${bawah} Z` : ''

  const label = (iso: string) => {
    const t = new Date(iso)
    return tempoh === '24j'
      ? `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
      : `${t.getDate()}/${t.getMonth() + 1}`
  }
  const indeksLabel = data.length > 1 ? [0, Math.round((data.length - 1) / 3), Math.round(((data.length - 1) * 2) / 3), data.length - 1] : [0]
  const akhir = titikMangsa[titikMangsa.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full overflow-visible" role="img" aria-label="Graf trend mangsa">
      <defs>
        <linearGradient id="kawasan-mangsa" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={BIRU} stopOpacity="0.28" />
          <stop offset="100%" stopColor={BIRU} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={W} y1={atas + (bawah - atas) * f} y2={atas + (bawah - atas) * f} className="stroke-neutral-200" strokeDasharray="3 4" />
      ))}
      {kawasan && <path d={kawasan} fill="url(#kawasan-mangsa)" />}
      {titikKeluarga.length > 1 && (
        <path d={laluan(titikKeluarga)} fill="none" stroke={OREN} strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
      )}
      {garis && <path d={garis} fill="none" stroke={BIRU} strokeWidth="2.75" strokeLinecap="round" />}
      {akhir && (
        <>
          <circle cx={akhir[0]} cy={akhir[1]} r="7" fill={BIRU} opacity="0.18" />
          <circle cx={akhir[0]} cy={akhir[1]} r="3.5" fill="#fff" stroke={BIRU} strokeWidth="2" />
        </>
      )}
      {indeksLabel.map((i, n) =>
        data[i] ? (
          <text
            key={`${i}-${n}`}
            x={x(i)}
            y={H - 2}
            fontSize="9"
            fill="#94a3b8"
            textAnchor={n === 0 ? 'start' : n === indeksLabel.length - 1 ? 'end' : 'middle'}
          >
            {label(data[i].masa)}
          </text>
        ) : null,
      )}
    </svg>
  )
}

function KadTrend() {
  const [tempoh, setTempoh] = useState<'24j' | '7h'>('24j')
  const data = useTrendMangsa(tempoh)
  const kini = data[data.length - 1]
  const mula = data[0]
  const beza = kini && mula ? kini.mangsa - mula.mangsa : 0

  return (
    <div className={kad}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: NAVY }}>
            Trend Mangsa
          </h3>
          <p className="text-xs text-neutral-500">Mangsa di PPS dibuka</p>
        </div>
        <div className="flex rounded-full bg-slate-100 p-0.5 text-[11px] font-semibold">
          {(['24j', '7h'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTempoh(t)}
              className={`rounded-full px-3 py-1 transition-colors ${
                tempoh === t ? 'bg-white text-[#0b2a5c] shadow-sm dark:text-[#7dd3fc]' : 'text-neutral-500 hover:text-neutral-700'
              }`}
            >
              {t === '24j' ? '24 JAM' : '7 HARI'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-end gap-3">
        <p className="text-3xl font-bold tabular-nums" style={{ color: NAVY }}>
          {nombor(kini?.mangsa ?? 0)}
        </p>
        {beza !== 0 && (
          <span
            className="mb-1 rounded-full px-2 py-0.5 text-xs font-semibold"
            style={{ background: beza > 0 ? `${OREN}1a` : `${BIRU}1a`, color: beza > 0 ? OREN : BIRU }}
          >
            {beza > 0 ? '▲' : '▼'} {nombor(Math.abs(beza))}
          </span>
        )}
      </div>

      {data.length > 0 ? (
        <GrafTrend data={data} tempoh={tempoh} />
      ) : (
        <div className="flex h-36 items-center justify-center text-xs text-neutral-400">Tiada data</div>
      )}

      <div className="mt-1 flex gap-4 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: BIRU }} /> Mangsa
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: OREN }} /> Keluarga
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Card 3: latest reports received
// ---------------------------------------------------------------------------
function KadLaporanTerkini() {
  const senarai = useLaporanTerkini(5)

  return (
    <div className={kad}>
      <h3 className="text-sm font-semibold" style={{ color: NAVY }}>
        Laporan Terkini
      </h3>
      <p className="text-xs text-neutral-500">Laporan Awal dan Semasa yang diterima</p>

      {senarai.length === 0 ? (
        <div className="flex h-36 flex-col items-center justify-center gap-1.5 text-xs text-neutral-400">
          <Inbox size={22} />
          Tiada laporan
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {senarai.map((l) => {
            const awal = l.jenis_laporan === 'awal'
            return (
              <li key={l.id} className="flex items-center gap-3 py-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: awal ? `${OREN}1a` : `${BIRU}1a`, color: awal ? OREN : BIRU }}
                >
                  <FileText size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold" style={{ color: NAVY }}>
                    {l.nama_bencana || l.jenis_bencana || 'Laporan'}
                  </p>
                  <p className="truncate text-[11px] text-neutral-500">
                    {awal ? 'Laporan Awal' : 'Laporan Semasa'}
                    {l.negeri && ` · ${l.negeri}`}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-neutral-400">{masaLalu(l.created_at)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page block
// ---------------------------------------------------------------------------
export function PapanUtama() {
  const { kategori, titik, pps, jalan, ringkasan, bencana, loading } = usePetaAwam()
  const { session, profile } = useAuth()
  // PPS dots only when switched on: hundreds of dots would bury the disaster points
  const [lapisan, setLapisan] = useState<Lapisan>({ titik: true, pps: false, paras: false, jalan: true, ppsData: false })
  const { ppsData, loadingPpsData } = usePpsDataAwam(!!lapisan.ppsData)
  // Phones only: the layers card and the insiden sheet open over the map (both start closed)
  const [bukaLapisan, setBukaLapisan] = useState(false)
  const [bukaInsiden, setBukaInsiden] = useState(false)
  // Laporan Insiden of the last 12 hours (own channel name, so it doesn't clash with the banner's)
  const insiden = useInsidenTerkini('papan-utama-insiden')


  const petaKategori = Object.fromEntries(kategori.map((k) => [k.key, k]))
  const terkini = Object.fromEntries(
    titik.flatMap((t) => {
      const d = dataTerkiniTitik(t, ringkasan, pps)
      return d ? [[t.id, d] as const] : []
    }),
  )
  const ppsPeta = pps.filter((p): p is PpsAwam & { latitude: number; longitude: number } => p.latitude != null && p.longitude != null) as PpsPeta[]

  // Figures of the cards (same rules as the banner and the Laporan Nasional)
  const mangsa = bencana.reduce((n, b) => n + b.mangsa, 0)
  const ppsDibuka = bencana.reduce((n, b) => n + b.pps_dibuka, 0)
  const keluarga =
    pps.reduce((n, p) => n + (p.jumlah_keluarga ?? 0), 0) +
    titik.filter((t) => !t.nama_bencana).reduce((n, t) => n + (t.jumlah_kir ?? 0), 0)
  // KL, Putrajaya and Labuan count as one state
  const negeri = new Set(bencana.flatMap((b) => b.negeri.map(kumpulanNegeri)))

  // Clickable only once logged in (the public page keeps plain figures)
  const bolehBuka = !!session && !!profile?.role
  const gelembung: GelembungProps[] = [
    { ikon: AlertTriangle, nilai: nombor(bencana.length), label: 'Bencana aktif', warna: OREN, ke: '/sekretariat/bencana' },
    { ikon: Users, nilai: nombor(mangsa), label: 'Mangsa', warna: BIRU, ke: '/sekretariat/pps' },
    { ikon: Tent, nilai: nombor(ppsDibuka), label: 'PPS dibuka', warna: BIRU, ke: '/sekretariat/pps' },
    { ikon: Home, nilai: nombor(keluarga), label: 'Keluarga', warna: OREN, ke: '/sekretariat/pps' },
    { ikon: MapPin, nilai: nombor(negeri.size), label: 'Negeri terjejas', warna: BIRU, ke: '/bencana' },
  ]

  // Layer buttons on the map (same idea as the Bencana tab)
  const chipLapisan: { kunci: keyof Lapisan; label: string; bil: number | string; warna: string }[] = [
    { kunci: 'titik', label: 'Titik Bencana', bil: titik.length, warna: 'bg-red-500' },
    { kunci: 'pps', label: 'PPS Dibuka', bil: ppsPeta.length, warna: 'bg-emerald-600' },
    { kunci: 'ppsData', label: 'PPS Berdaftar', bil: loadingPpsData ? '…' : ppsData.length, warna: 'bg-sky-500' },
    ...(jalan.length > 0
      ? [{ kunci: 'jalan' as const, label: 'Jalan Ditutup', bil: jalan.length, warna: 'bg-orange-600' }]
      : []),
  ]
  const togol = (k: keyof Lapisan) => setLapisan((l) => ({ ...l, [k]: !l[k] }))

  // Legend: only what is switched on, and only the categories present on the map
  const kategoriAda = lapisan.titik ? kategori.filter((k) => titik.some((t) => t.kategori === k.key)) : []
  const adaLegenda = kategoriAda.length > 0 || lapisan.pps || lapisan.ppsData || (lapisan.jalan && jalan.length > 0)
  const legenda = (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-neutral-600">
      {kategoriAda.map((k) => {
        const Ikon = ikonKategori(k.ikon)
        return (
          <span key={k.key} className="flex items-center gap-1">
            <span className="flex h-4 w-4 items-center justify-center rounded-full" style={{ background: warnaSelamat(k.warna) }}>
              <Ikon size={9} color="#fff" />
            </span>
            {k.label}
          </span>
        )
      })}
      {lapisan.pps && (
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-full border-2 border-white shadow" style={{ background: '#16a34a' }} /> PPS dibuka
        </span>
      )}
      {lapisan.ppsData && (
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-full border-2 border-white shadow" style={{ background: '#0ea5e9' }} /> PPS berdaftar
        </span>
      )}
      {lapisan.jalan && jalan.length > 0 && (
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-[3px] border-2 border-white bg-orange-600 shadow" /> Jalan ditutup
        </span>
      )}
    </div>
  )

  // Right of the map: disasters, then Laporan Insiden. Each one collapses; open ones scroll.
  const panel = (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <PanelInsidenTerkini bencana={bencana} pps={pps} titik={titik} kategori={kategori} />
      <PanelLaporanInsiden senarai={insiden.senarai} kini={insiden.kini} />
    </div>
  )

  return (
    <div className="space-y-4">
      {/* Key figures: one row above the map. Logged-in staff can click them to open the matching page. */}
      <div className="grid grid-cols-5 gap-2 sm:gap-3">
        {gelembung.map((g) => (
          <KadAngka key={g.label} {...g} boleh={bolehBuka} />
        ))}
      </div>

      {/* Phones: the map takes the full width (panel and layers open over it).
          Tablets and up: map | insiden panel on the right. */}
      <div className="grid h-[42dvh] min-h-[300px] grid-cols-1 sm:h-[480px] sm:grid-cols-[minmax(0,1fr)_12rem] sm:gap-4 lg:h-[clamp(480px,calc(100dvh-22rem),680px)] lg:grid-cols-[minmax(0,1fr)_15rem] xl:grid-cols-[minmax(0,1fr)_16rem]">
        {/* `isolate` keeps Leaflet's z-indexes inside this box, so the mobile menu and modals stay above the map */}
        <div className="relative isolate h-full min-h-0 overflow-hidden rounded-3xl border border-white/70 shadow-[0_20px_60px_rgba(11,42,92,0.15)]">
          <PetaBencana
            titik={titik}
            terkini={terkini}
            kategori={petaKategori}
            pps={ppsPeta}
            paras={[]}
            jalan={jalan}
            lapisan={lapisan}
            negeriFokus=""
            zoomRoda={false}

          />

          {/* Title: tablets and up */}
          <div className="pointer-events-none absolute left-4 top-4 z-[600] hidden items-center gap-2 rounded-full bg-white/85 px-3 py-1.5 shadow-md backdrop-blur-md sm:flex">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: OREN }} />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: OREN }} />
            </span>
            <span className="text-xs font-semibold" style={{ color: NAVY }}>
              Peta Bencana · Masa nyata
            </span>
            {loading && <Activity size={13} className="animate-pulse text-neutral-400" />}
          </div>

          {/* Layers, tablets and up: chips (click to show / hide) */}
          <div className="absolute right-4 top-4 z-[600] hidden max-w-[55%] flex-wrap justify-end gap-1.5 sm:flex">
            {chipLapisan.map((c) => (
              <button
                key={c.kunci}
                type="button"
                onClick={() => togol(c.kunci)}
                aria-pressed={lapisan[c.kunci]}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur-md transition-colors ${
                  lapisan[c.kunci] ? 'bg-white/95 text-neutral-800' : 'bg-white/60 text-neutral-400'
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${lapisan[c.kunci] ? c.warna : 'bg-neutral-300'}`} />
                {c.label}
                <span className="tabular-nums text-neutral-500">{c.bil}</span>
              </button>
            ))}
          </div>

          {/* Legend: tablets and up */}
          {adaLegenda && (
            <div className="pointer-events-none absolute bottom-7 left-3 z-[600] hidden max-w-[60%] rounded-2xl bg-white/85 px-3 py-2.5 text-[11px] shadow-md backdrop-blur-md sm:block">
              {legenda}
            </div>
          )}

          {/* ---------------- Phones only ---------------- */}
          {/* Tap outside an open card or sheet to close it */}
          {(bukaLapisan || bukaInsiden) && (
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => {
                setBukaLapisan(false)
                setBukaInsiden(false)
              }}
              className="absolute inset-0 z-[590] bg-black/10 sm:hidden"
            />
          )}

          {/* Layers button + card (toggles and legend) */}
          <button
            type="button"
            onClick={() => {
              setBukaLapisan((v) => !v)
              setBukaInsiden(false)
            }}
            aria-expanded={bukaLapisan}
            className="absolute right-3 top-3 z-[620] flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-2 text-xs font-semibold text-neutral-800 shadow-md backdrop-blur-md sm:hidden"
          >
            <Layers size={15} />
            Lapisan
            {loading && <Activity size={12} className="animate-pulse text-neutral-400" />}
          </button>
          {bukaLapisan && (
            <div className="absolute right-3 top-14 z-[620] w-64 max-w-[calc(100%-1.5rem)] rounded-2xl bg-white/95 p-2 shadow-xl backdrop-blur-md sm:hidden">
              {chipLapisan.map((c) => {
                const hidup = !!lapisan[c.kunci]
                return (
                  <button
                    key={c.kunci}
                    type="button"
                    onClick={() => togol(c.kunci)}
                    aria-pressed={hidup}
                    className="flex w-full items-center gap-2 rounded-xl px-2 py-2.5 text-left text-xs font-semibold active:bg-slate-100"
                  >
                    <span className={`h-3 w-3 shrink-0 rounded-full ${hidup ? c.warna : 'bg-neutral-300'}`} />
                    <span className={`flex-1 ${hidup ? 'text-neutral-800' : 'text-neutral-400'}`}>{c.label}</span>
                    <span className="tabular-nums text-neutral-500">{c.bil}</span>
                    <span className={`h-4 w-7 shrink-0 rounded-full p-0.5 transition-colors ${hidup ? 'bg-emerald-500' : 'bg-neutral-300'}`}>
                      <span className={`block h-3 w-3 rounded-full bg-[#ffffff] transition-transform ${hidup ? 'translate-x-3' : ''}`} />
                    </span>
                  </button>
                )
              })}
              {adaLegenda && <div className="mt-1 border-t border-slate-100 px-2 pt-2 text-[11px]">{legenda}</div>}
            </div>
          )}

          {/* Insiden button + sheet */}
          <button
            type="button"
            onClick={() => {
              setBukaInsiden((v) => !v)
              setBukaLapisan(false)
            }}
            aria-expanded={bukaInsiden}
            className="absolute bottom-7 left-3 z-[620] flex h-9 items-center gap-1.5 rounded-full bg-white/95 px-3 text-xs font-semibold text-neutral-800 shadow-md backdrop-blur-md sm:hidden"
          >
            <ShieldAlert size={15} className="text-red-600" />
            Insiden
            <span className="rounded-full bg-red-600 px-1.5 text-[11px] tabular-nums text-white">{bencana.length + insiden.senarai.length}</span>
          </button>
          {bukaInsiden && (
            <div className="absolute inset-x-2 bottom-2 z-[650] flex max-h-[75%] flex-col rounded-3xl bg-white p-2 shadow-xl sm:hidden">
              <button
                type="button"
                onClick={() => setBukaInsiden(false)}
                aria-label="Tutup"
                className="absolute -top-10 right-1 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white text-neutral-600 shadow-md"
              >
                <X size={16} />
              </button>
              {panel}
            </div>
          )}
        </div>

        {/* Insiden panel beside the map: tablets and up */}
        <div className="hidden min-h-0 sm:block">{panel}</div>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <KadTrend />
        <KadLaporanTerkini />
      </div>
    </div>
  )
}