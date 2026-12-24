import { useState } from 'react'
import { ShieldAlert, Users, Inbox, ChevronDown } from 'lucide-react'
import type { BencanaAktifAwam, PpsAwam } from '../lib/petaAwam'
import { ikonKategori, warnaSelamat } from '../lib/titikBencana'
import type { KategoriBencana, TitikBencana } from '../lib/titikBencana'

// Laman Utama, next to the map: the active disasters, minimal timeline style.
// Same data as the figure cards (peta_awam), so it is public-safe and live.
// Collapsible; the list scrolls.
const NAVY = 'var(--warna-navy)'

const nombor = (n: number) => n.toLocaleString('ms-MY')
const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

type Props = {
  bencana: BencanaAktifAwam[]
  pps: PpsAwam[]
  titik: TitikBencana[]
  kategori: KategoriBencana[]
}

export function PanelInsidenTerkini({ bencana, pps, titik, kategori }: Props) {
  const [terbuka, setTerbuka] = useState(true)
  const tarikh = new Date().toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' })

  const baris = bencana.map((b) => {
    const nama = norm(b.nama)
    const ppsIni = pps.filter((p) => norm(p.nama_bencana) === nama)
    const titikIni = titik.filter((t) => norm(t.nama_bencana) === nama)
    const keluarga = ppsIni.reduce((n, p) => n + (p.jumlah_keluarga ?? 0), 0)
    const daerah = ppsIni.find((p) => p.daerah)?.daerah ?? titikIni.find((t) => t.daerah)?.daerah ?? null
    // Category (icon + colour): by the disaster type label, else by its map point
    const kat =
      kategori.find((k) => norm(k.label) === norm(b.jenis)) ??
      kategori.find((k) => k.key === titikIni[0]?.kategori)
    return { b, keluarga, daerah, kat }
  })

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
        <ShieldAlert size={20} className="shrink-0 text-red-600" />
        <span className="flex-1 text-sm font-extrabold uppercase tracking-wide sm:text-base" style={{ color: NAVY }}>
          Insiden Terkini
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-neutral-600">
          {baris.length}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-neutral-400 transition-transform ${terbuka ? '' : '-rotate-90'}`} />
      </button>

      {terbuka && (
        <>
          <p className="px-3 pb-1 text-[10px] leading-tight text-neutral-500 sm:px-4 sm:text-[11px]">
            Ringkasan operasi semasa • {tarikh}
          </p>
          {baris.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 pb-6 pt-4 text-xs text-neutral-400">
              <Inbox size={22} />
              Tiada bencana aktif
            </div>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-2 sm:px-4">
              {baris.map(({ b, keluarga, daerah, kat }) => {
                const warna = warnaSelamat(kat?.warna)
                const Ikon = ikonKategori(kat?.ikon)
                return (
                  <li key={b.kunci} className="flex gap-2.5 border-t border-slate-100 py-3 first:border-t-0 sm:gap-3">
                    {/* Icon circle with the timeline line under it */}
                    <div className="flex shrink-0 flex-col items-center">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-full sm:h-10 sm:w-10"
                        style={{ background: `${warna}1a`, color: warna }}
                      >
                        <Ikon size={17} />
                      </span>
                      <span className="mt-1 w-px flex-1 bg-sky-200" />
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold uppercase leading-tight sm:text-sm" style={{ color: NAVY }}>
                        {b.negeri.join(', ')}
                        {daerah && ` • ${daerah}`}
                      </p>
                      <span
                        title={b.nama}
                        className="mt-1.5 inline-block rounded-lg px-2 py-0.5 text-[11px] font-semibold sm:text-xs"
                        style={{ background: `${warna}1a`, color: warna }}
                      >
                        {b.jenis || b.nama}
                      </span>
                      <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-neutral-600 sm:text-xs">
                        <Users size={13} className="mt-0.5 shrink-0 text-neutral-400" />
                        <span>
                          {nombor(b.pps_dibuka)} PPS dibuka | {nombor(keluarga)} keluarga |{' '}
                          <span className="font-semibold" style={{ color: NAVY }}>
                            {nombor(b.mangsa)} mangsa
                          </span>
                        </span>
                      </p>
                    </div>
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