import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Megaphone, MapPin, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useRealtime } from '../lib/realtime'

// Laman Utama banner: Laporan Insiden of the last 12 hours, as coloured cards that
// scroll like the "Bencana Aktif" row, plus a short notice when a new one arrives.
// Public too (read through insiden_terkini_awam: no reporter details, no "Bukan Bencana").

export type InsidenTerkini = {
  id: string
  ringkasan: string
  tempat: string
  daerah: string
  negeri: string
  tarikh_masa: string
  created_at: string
  status: 'baharu' | 'disahkan_bencana'
}

// Colour by time since the insiden was received
const JAM = 3_600_000
export const HAD_MERAH = 2 * JAM // under 2 h: red
const HAD_KUNING = 8 * JAM // 2 to 8 h: yellow, then green
const HAD_PAPAR = 12 * JAM // gone after 12 h
const TEMPOH_NOTIS = 10_000 // the "Insiden baharu" notice stays 10 s

type Warna = { kad: string; label: string; teks: string; titik: string }
const MERAH: Warna = { kad: 'border-red-200 bg-red-50', label: 'bg-red-600', teks: 'text-red-700', titik: 'bg-red-500' }
const KUNING: Warna = { kad: 'border-amber-200 bg-amber-50', label: 'bg-amber-500', teks: 'text-amber-700', titik: 'bg-amber-500' }
const HIJAU: Warna = { kad: 'border-emerald-200 bg-emerald-50', label: 'bg-emerald-600', teks: 'text-emerald-700', titik: 'bg-emerald-500' }

export function warnaUmur(umur: number): Warna {
  if (umur < HAD_MERAH) return MERAH
  if (umur < HAD_KUNING) return KUNING
  return HIJAU
}

export function masaLalu(umur: number) {
  const minit = Math.max(0, Math.round(umur / 60_000))
  if (minit < 1) return 'baru sahaja'
  if (minit < 60) return `${minit} minit lalu`
  return `${Math.floor(minit / 60)} jam lalu`
}

export const lokasi = (i: InsidenTerkini) => [i.tempat, i.daerah, i.negeri].filter(Boolean).join(', ')

// Kept between visits of the Laman Utama, so the row shows at once (and a
// known insiden never pops up again as "new")
let simpanan: InsidenTerkini[] | null = null

export function useInsidenTerkini(saluran = 'amaran-banner-insiden') {
  const [senarai, setSenarai] = useState<InsidenTerkini[]>(() => simpanan ?? [])
  const [baharu, setBaharu] = useState<InsidenTerkini | null>(null)
  const [kini, setKini] = useState(() => Date.now())
  // Insiden already seen; null until the first load (nothing pops up on arrival)
  const dikenali = useRef<Set<string> | null>(simpanan ? new Set(simpanan.map((i) => i.id)) : null)

  const muat = useCallback(async () => {
    const { data, error } = await supabase.rpc('insiden_terkini_awam')
    if (error) return // keep what is on screen
    const baris = (data as InsidenTerkini[]) ?? []
    const lama = dikenali.current
    if (lama) {
      const masuk = baris.filter((i) => !lama.has(i.id))
      if (masuk.length > 0) setBaharu(masuk[0]) // newest first
    }
    dikenali.current = new Set(baris.map((i) => i.id))
    simpanan = baris
    setSenarai(baris)
    setKini(Date.now())
  }, [])

  useEffect(() => {
    muat()
  }, [muat])
  // Live for PKOP; the public page (Realtime blocked by RLS) checks every minute
  useRealtime(saluran, ['laporan_insiden'], muat, { tinjau: 60_000 })

  // Colours and "x minit lalu" move with time alone
  useEffect(() => {
    const t = setInterval(() => setKini(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!baharu) return
    const t = setTimeout(() => setBaharu(null), TEMPOH_NOTIS)
    return () => clearTimeout(t)
  }, [baharu])

  const semasa = senarai.filter((i) => kini - new Date(i.created_at).getTime() < HAD_PAPAR)
  return { senarai: semasa, baharu, tutupBaharu: () => setBaharu(null), kini }
}

// Short notice at the top of the banner when a new insiden arrives
export function NotisInsidenBaharu({ insiden, onTutup }: { insiden: InsidenTerkini | null; onTutup: () => void }) {
  return (
    <AnimatePresence>
      {insiden && (
        <motion.div
          key={insiden.id}
          role="status"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-2 bg-red-600 px-5 py-2.5 text-sm text-white">
            <Megaphone size={16} className="shrink-0" />
            <span className="shrink-0 font-bold tracking-wide">INSIDEN BAHARU</span>
            <span className="w-0 min-w-0 flex-1 truncate">
              {insiden.ringkasan} · {lokasi(insiden)}
            </span>
            <button
              type="button"
              onClick={onTutup}
              aria-label="Tutup"
              className="shrink-0 rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function KadInsiden({ i, kini, baru }: { i: InsidenTerkini; kini: number; baru: boolean }) {
  const umur = kini - new Date(i.created_at).getTime()
  const w = warnaUmur(umur)
  // Two short lines, so the banner stays low on the video wall
  return (
    <span
      className={`mr-3 flex w-72 shrink-0 flex-col gap-0.5 rounded-xl border px-3 py-1.5 ${w.kad} ${
        // Red (under 2 h): blinks softly while it scrolls, with a red outline
        umur < HAD_MERAH ? 'insiden-kelip ring-1 ring-red-400' : ''
      } ${baru ? 'ring-2 ring-red-400' : ''}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white ${w.label}`}>INSIDEN</span>
        <span className="truncate text-sm font-semibold text-neutral-900">{i.ringkasan}</span>
      </span>
      <span className="flex min-w-0 items-center gap-1 text-[11px] text-neutral-600">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${w.titik} ${umur < HAD_MERAH ? 'animate-pulse' : ''}`} />
        <span className={`shrink-0 font-semibold ${w.teks}`}>{masaLalu(umur)}</span>
        <MapPin size={11} className="ml-1 shrink-0" />
        <span className="truncate">{lokasi(i)}</span>
        <span className="ml-auto shrink-0 pl-1 text-[10px] font-medium text-neutral-500">
          {i.status === 'disahkan_bencana' ? 'Disahkan' : 'Dalam penilaian'}
        </span>
      </span>
    </span>
  )
}

// Row of the banner: scrolls like "Bencana Aktif" (two copies, pauses on hover)
export function JalurInsiden({ senarai, kini, baruId }: { senarai: InsidenTerkini[]; kini: number; baruId?: string }) {
  const bekasRef = useRef<HTMLDivElement>(null)
  const [lebarBekas, setLebarBekas] = useState(0)
  useEffect(() => {
    const el = bekasRef.current
    if (!el) return
    const pemerhati = new ResizeObserver(([e]) => setLebarBekas(e.contentRect.width))
    pemerhati.observe(el)
    return () => pemerhati.disconnect()
  }, [])

  // About 8 s per card, so each one stays readable
  const tempoh = Math.max(20, senarai.length * 8)
  const kad = (kunci: string) =>
    senarai.map((i) => <KadInsiden key={`${kunci}-${i.id}`} i={i} kini={kini} baru={i.id === baruId} />)

  return (
    <div className="flex items-center gap-3 border-t border-white/60 px-5 py-2 first:border-t-0">
      <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-orange-600">
        <Megaphone size={14} />
        <span className="hidden sm:inline">Insiden Terkini</span> ({senarai.length})
      </span>
      <div ref={bekasRef} className="relative w-0 min-w-0 flex-1 overflow-hidden [contain:inline-size]" aria-label="Senarai insiden terkini">
        <div className="amaran-limpas flex w-max" style={{ animationDuration: `${tempoh}s` }}>
          <span className="flex shrink-0" style={{ minWidth: lebarBekas }}>
            {kad('a')}
          </span>
          <span aria-hidden="true" className="flex shrink-0" style={{ minWidth: lebarBekas }}>
            {kad('b')}
          </span>
        </div>
      </div>
    </div>
  )
}
