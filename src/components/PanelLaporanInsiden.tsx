import { useState } from 'react'
import { Megaphone, MapPin, ChevronDown, Inbox } from 'lucide-react'
import { HAD_MERAH, warnaUmur, lokasi, masaLalu } from './JalurInsiden'
import type { InsidenTerkini } from './JalurInsiden'

// Laman Utama, right of the map: Laporan Insiden of the last 12 hours, same look as the
// "Insiden Terkini" panel. Colour by age (red under 2 h and blinking, yellow, green).
// Collapsible; the list scrolls.
const NAVY = 'var(--warna-navy)'

export function PanelLaporanInsiden({ senarai, kini }: { senarai: InsidenTerkini[]; kini: number }) {
  const [terbuka, setTerbuka] = useState(true)
  const [diperluas, setDiperluas] = useState<string | null>(null)

  return (
    <div
      className={`flex flex-col rounded-3xl border border-white/70 bg-white/70 shadow-[0_10px_40px_rgba(11,42,92,0.08)] backdrop-blur-md ${
        terbuka ? 'min-h-0 flex-1' : 'shrink-0'
      }`}
    >
      <button
        type="button"
        onClick={() => setTerbuka((v) => !v)}
        aria-expanded={terbuka}
        className="flex w-full items-center gap-2 px-3 py-3.5 text-left sm:px-4"
      >
        <Megaphone size={20} className="shrink-0 text-orange-600" />
        <span className="flex-1 text-sm font-extrabold uppercase tracking-wide sm:text-base" style={{ color: NAVY }}>
          Laporan Insiden
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-neutral-600">
          {senarai.length}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-neutral-400 transition-transform ${terbuka ? '' : '-rotate-90'}`} />
      </button>

      {terbuka && (
        <>
          <p className="px-3 pb-1 text-[10px] leading-tight text-neutral-500 sm:px-4 sm:text-[11px]">
            Diterima dalam 12 jam lepas
          </p>
          {senarai.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 pb-6 pt-4 text-xs text-neutral-400">
              <Inbox size={22} />
              Tiada insiden baharu
            </div>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-2 sm:px-4">
              {senarai.map((i) => {
                const umur = kini - new Date(i.created_at).getTime()
                const w = warnaUmur(umur)
                const merah = umur < HAD_MERAH
                const buka = diperluas === i.id
                return (
                  <li key={i.id} className="border-t border-slate-100 first:border-t-0">
                    <button
                      type="button"
                      onClick={() => setDiperluas(buka ? null : i.id)}
                      aria-expanded={buka}
                      className="flex w-full gap-2.5 py-3 text-left sm:gap-3"
                    >
                      {/* Icon circle with the timeline line under it */}
                      <div className="flex shrink-0 flex-col items-center">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full border sm:h-10 sm:w-10 ${w.kad} ${
                            merah ? 'insiden-kelip' : ''
                          }`}
                        >
                          <Megaphone size={16} className={w.teks} />
                        </span>
                        <span className="mt-1 w-px flex-1 bg-sky-200" />
                        <span className={`h-1.5 w-1.5 rounded-full ${w.titik} ${merah ? 'animate-pulse' : ''}`} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-bold leading-snug sm:text-sm ${buka ? '' : 'line-clamp-3'}`}
                          style={{ color: NAVY }}
                        >
                          {i.ringkasan}
                        </p>
                        <span
                          className={`mt-1.5 inline-block rounded-lg px-2 py-0.5 text-[11px] font-semibold text-white sm:text-xs ${w.label}`}
                        >
                          {masaLalu(umur)}
                        </span>
                        <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-neutral-600 sm:text-xs">
                          <MapPin size={13} className="mt-0.5 shrink-0 text-neutral-400" />
                          <span className={buka ? '' : 'line-clamp-2'}>{lokasi(i)}</span>
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-neutral-500">
                          {i.status === 'disahkan_bencana' ? 'Disahkan bencana' : 'Dalam penilaian'}
                        </p>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}