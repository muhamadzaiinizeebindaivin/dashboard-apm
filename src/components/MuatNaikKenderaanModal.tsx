import { useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, UploadCloud, Download } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { bacaKenderaanExcel, muatTurunTemplatKenderaan } from '../lib/bacaKenderaanExcel'
import type { BarisKenderaan } from '../lib/bacaKenderaanExcel'
import { JENIS_LABEL, KEADAAN_LABEL, normalKeadaan } from '../lib/kenderaanVisual'
import type { KenderaanRow } from './KenderaanDetailPanel'

type Props = {
  open: boolean
  negeriTetap: string | null // PKON: their state; PKOP: null
  kenderaan: KenderaanRow[] // vehicles already recorded (matched by plate)
  onClose: () => void
  onSelesai: (baharu: number, kemaskini: number) => void
}

const kunciPlat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function MuatNaikKenderaanModal({ open, negeriTetap, kenderaan, onClose, onSelesai }: Props) {
  const [baris, setBaris] = useState<BarisKenderaan[] | null>(null)
  const [namaFail, setNamaFail] = useState('')
  const [ralat, setRalat] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)

  const sedia = useMemo(() => new Map(kenderaan.map((k) => [kunciPlat(k.nombor_plat), k.id])), [kenderaan])
  const semua = baris ?? []
  const sah = semua.filter((b) => !b.ralat)
  const baharu = sah.filter((b) => !sedia.has(kunciPlat(b.nombor_plat)))
  const kemaskini = sah.filter((b) => sedia.has(kunciPlat(b.nombor_plat)))
  const bilRalat = semua.length - sah.length

  function reset() {
    setBaris(null)
    setNamaFail('')
    setRalat('')
  }

  function tutup() {
    if (menyimpan) return
    reset()
    onClose()
  }

  async function pilihFail(e: ChangeEvent<HTMLInputElement>) {
    const fail = e.target.files?.[0]
    e.target.value = ''
    if (!fail) return
    setRalat('')
    setBaris(null)
    const hasil = await bacaKenderaanExcel(fail, negeriTetap)
    if ('ralat' in hasil) {
      setRalat(hasil.ralat)
      return
    }
    setNamaFail(fail.name)
    setBaris(hasil.baris)
  }

  async function simpan() {
    if (sah.length === 0) return
    setMenyimpan(true)
    setRalat('')
    const rekod = (b: BarisKenderaan) => ({
      nama_kenderaan: b.nama_kenderaan,
      nombor_plat: b.nombor_plat,
      jenis_kenderaan: b.jenis_kenderaan,
      keadaan: b.keadaan,
      keterangan_kerosakan: b.keterangan_kerosakan,
      negeri: b.negeri,
      daerah: b.daerah,
    })

    if (baharu.length > 0) {
      const { error } = await supabase.from('logistik_kenderaan').insert(baharu.map(rekod))
      if (error) {
        setRalat('Gagal menyimpan kenderaan baharu. Sila cuba lagi.')
        setMenyimpan(false)
        return
      }
    }

    let gagal = 0
    const dikemaskini = kemaskini.flatMap((b) => {
      const id = sedia.get(kunciPlat(b.nombor_plat))
      return id ? [{ id, b }] : []
    })
    for (let i = 0; i < dikemaskini.length; i += 20) {
      const hasil = await Promise.all(
        dikemaskini
          .slice(i, i + 20)
          .map(({ id, b }) => supabase.from('logistik_kenderaan').update(rekod(b)).eq('id', id)),
      )
      gagal += hasil.filter((h) => h.error).length
    }
    setMenyimpan(false)

    if (gagal > 0) {
      setRalat(`${gagal} kenderaan gagal dikemas kini. Muat naik semula fail yang sama untuk mencuba lagi.`)
      return
    }
    const bilBaharu = baharu.length
    const bilKemaskini = kemaskini.length
    reset()
    onSelesai(bilBaharu, bilKemaskini)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4 backdrop-blur-sm"
          onClick={tutup}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/60 bg-white/95 p-5 shadow-xl backdrop-blur-md sm:p-6"
          >
            <button
              onClick={tutup}
              className="absolute right-4 top-4 rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600"
            >
              <X size={18} />
            </button>
            <h2 className="text-base font-semibold text-neutral-900">Muat Naik Kenderaan (Excel)</h2>
            <p className="mt-1 text-xs text-neutral-500">
              Lajur: Nama Kenderaan, Nombor Plat, Jenis (4WD / Ambulans / Lori / Motorsikal / Marin), Keadaan (Baik /
              Selenggara / Rosak), Negeri, Daerah, Keterangan. Nombor plat yang sudah wujud akan dikemas kini.
              {negeriTetap ? ` Hanya negeri ${negeriTetap} diterima.` : ''}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
                <UploadCloud size={16} />
                {namaFail ? 'Tukar fail' : 'Pilih fail Excel'}
                <input type="file" accept=".xlsx,.xls" onChange={pilihFail} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => void muatTurunTemplatKenderaan()}
                className="flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:border-emerald-600 hover:text-emerald-700"
              >
                <Download size={16} />
                Muat turun templat
              </button>
            </div>

            {ralat && <p className="mt-3 text-sm text-red-600">{ralat}</p>}

            {baris && (
              <>
                <p className="mt-4 text-sm text-neutral-700">
                  <span className="font-medium">{namaFail}</span>: {baharu.length} baharu · {kemaskini.length} dikemas
                  kini
                  {bilRalat > 0 && <span className="font-medium text-red-600"> · {bilRalat} ralat (tidak disimpan)</span>}
                </p>
                <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-neutral-100">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-neutral-50 text-neutral-500">
                      <tr>
                        <th className="px-3 py-2">Baris</th>
                        <th className="px-3 py-2">Plat</th>
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">Jenis</th>
                        <th className="px-3 py-2">Keadaan</th>
                        <th className="px-3 py-2">Negeri / Daerah</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {semua.slice(0, 200).map((b) => (
                        <tr key={b.baris} className={`border-t border-neutral-100 ${b.ralat ? 'bg-red-50' : ''}`}>
                          <td className="px-3 py-1.5 text-neutral-400">{b.baris}</td>
                          <td className="px-3 py-1.5 font-medium">{b.nombor_plat || '—'}</td>
                          <td className="px-3 py-1.5">{b.nama_kenderaan || '—'}</td>
                          <td className="px-3 py-1.5">{JENIS_LABEL[b.jenis_kenderaan] ?? '—'}</td>
                          <td className="px-3 py-1.5">{b.keadaan ? KEADAAN_LABEL[normalKeadaan(b.keadaan)] : '—'}</td>
                          <td className="px-3 py-1.5">{[b.negeri, b.daerah].filter(Boolean).join(' / ') || '—'}</td>
                          <td className="px-3 py-1.5">
                            {b.ralat ? (
                              <span className="font-medium text-red-600">{b.ralat}</span>
                            ) : sedia.has(kunciPlat(b.nombor_plat)) ? (
                              <span className="text-amber-700">Kemas kini</span>
                            ) : (
                              <span className="text-emerald-700">Baharu</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {semua.length > 200 && (
                  <p className="mt-1 text-xs text-neutral-400">200 baris pertama dipaparkan; semua baris sah akan disimpan.</p>
                )}
              </>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={tutup}
                disabled={menyimpan}
                className="rounded-full border border-neutral-200 px-4 py-2 text-sm font-medium text-neutral-700 hover:border-neutral-300 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                onClick={simpan}
                disabled={menyimpan || sah.length === 0}
                className="rounded-full bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {menyimpan ? 'Menyimpan...' : `Simpan ${sah.length} kenderaan`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}