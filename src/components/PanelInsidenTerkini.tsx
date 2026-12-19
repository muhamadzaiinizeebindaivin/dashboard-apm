import { useCallback, useEffect, useState } from 'react'
import { Megaphone, MapPin, Clock3, ChevronDown, Inbox, Camera } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useRealtime } from '../lib/realtime'
import { useGambarInsiden } from '../lib/gambarInsiden'
import { warnaUmur, lokasi } from './JalurInsiden'
import type { InsidenTerkini } from './JalurInsiden'

// Laman Utama, left of the map: the last insiden received, whatever their age
// (the banner keeps its own 12 h rule). Click one to open its details.
// Public too: no reporter details, no "Bukan Bencana".
const NAVY = 'var(--warna-navy)'
const JAM = 3_600_000
const HAD_LAMA = 12 * JAM // older than this: grey instead of red / yellow / green

const KELABU = { kad: 'border-neutral-200 bg-neutral-50', label: 'bg-neutral-500', teks: 'text-neutral-600', titik: 'bg-neutral-400' }

const masaPenuh = (iso: string) =>
  new Date(iso).toLocaleString('ms-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

function umurTeks(umur: number) {
  const minit = Math.max(0, Math.round(umur / 60_000))
  if (minit < 1) return 'baru sahaja'
  if (minit < 60) return `${minit} minit lalu`
  const jam = Math.floor(minit / 60)
  if (jam < 24) return `${jam} jam lalu`
  return `${Math.floor(jam / 24)} hari lalu`
}

// Kept between visits, so the panel shows at once
let simpanan: InsidenTerkini[] | null = null

function useInsidenPanel(had = 5) {
  const [senarai, setSenarai] = useState<InsidenTerkini[]>(() => simpanan ?? [])
  const [kini, setKini] = useState(() => Date.now())

  const muat = useCallback(async () => {
    const { data, error } = await supabase.rpc('insiden_panel_awam', { p_had: had })
    if (error) return // keep what is on screen
    simpanan = (data as InsidenTerkini[]) ?? []
    setSenarai(simpanan)
    setKini(Date.now())
  }, [had])

  useEffect(() => {
    void muat()
  }, [muat])
  // Live for staff; the public page (Realtime blocked by RLS) checks every minute
  useRealtime('panel-insiden', ['laporan_insiden'], muat, { tinjau: 60_000 })

  // "x minit lalu" and the colours move with time alone
  useEffect(() => {
    const t = setInterval(() => setKini(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  return { senarai, kini }
}

export function PanelInsidenTerkini() {
  const { senarai, kini } = useInsidenPanel(5)
  const [terbuka, setTerbuka] = useState<string | null>(null)
  const gambar = useGambarInsiden(senarai.map((i) => i.id))

  return (
    <div className="flex h-full max-h-[26rem] min-h-0 flex-col rounded-3xl border border-white/70 bg-white/70 shadow-[0_10px_40px_rgba(11,42,92,0.08)] backdrop-blur-md lg:max-h-none">
      <div className="flex items-center gap-2 px-4 pt-4">
        <Megaphone size={16} className="text-red-600" />
        <h3 className="text-sm font-semibold" style={{ color: NAVY }}>
          Insiden Terkini
        </h3>
        <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-neutral-600">
          {senarai.length}
        </span>
      </div>
      <p className="px-4 pb-2 text-[11px] text-neutral-500">Insiden terakhir diterima</p>

      {senarai.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 pb-6 text-xs text-neutral-400">
          <Inbox size={22} />
          Tiada insiden direkodkan
        </div>
      ) : (
        <ul className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
          {senarai.map((i) => {
            const umur = kini - new Date(i.created_at).getTime()
            const warna = umur >= HAD_LAMA ? KELABU : warnaUmur(umur)
            const buka = terbuka === i.id
            return (
              <li key={i.id} className={`rounded-2xl border ${warna.kad}`}>
                <button
                  type="button"
                  onClick={() => setTerbuka(buka ? null : i.id)}
                  aria-expanded={buka}
                  className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left"
                >
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${warna.titik}`} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-semibold ${warna.teks} ${buka ? '' : 'line-clamp-2'}`}>{i.ringkasan}</p>
                    <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                      {i.daerah}, {i.negeri} · {umurTeks(umur)}
                    </p>
                  </div>
                  {(gambar[i.id]?.length ?? 0) > 0 && <Camera size={13} className="mt-0.5 shrink-0 text-neutral-400" />}
                  <ChevronDown
                    size={15}
                    className={`mt-0.5 shrink-0 text-neutral-400 transition-transform ${buka ? 'rotate-180' : ''}`}
                  />
                </button>

                {buka && (
                  <dl className="space-y-1.5 border-t border-black/5 px-3 py-2.5 text-[11px]">
                    <div className="flex gap-2">
                      <MapPin size={13} className="mt-0.5 shrink-0 text-neutral-400" />
                      <dd className="text-neutral-700">{lokasi(i)}</dd>
                    </div>
                    <div className="flex gap-2">
                      <Clock3 size={13} className="mt-0.5 shrink-0 text-neutral-400" />
                      <dd className="text-neutral-700">
                        Berlaku: {masaPenuh(i.tarikh_masa)}
                        <br />
                        Diterima: {masaPenuh(i.created_at)}
                      </dd>
                    </div>
                    {(gambar[i.id]?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {gambar[i.id].map((u) => (
                          <a
                            key={u}
                            href={u}
                            target="_blank"
                            rel="noreferrer"
                            className="block h-16 w-16 overflow-hidden rounded-lg border border-white/70"
                          >
                            <img src={u} alt="Gambar insiden" loading="lazy" className="h-full w-full object-cover" />
                          </a>
                        ))}
                      </div>
                    )}
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 font-semibold ${
                        i.status === 'disahkan_bencana' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {i.status === 'disahkan_bencana' ? 'Disahkan Bencana' : 'Baharu'}
                    </span>
                  </dl>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}