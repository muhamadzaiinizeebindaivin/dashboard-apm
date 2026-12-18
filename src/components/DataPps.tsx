import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Search, UploadCloud, Download, Inbox, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { ambilSemua } from '../lib/ambilSemua'
import { bacaDataPps, muatTurunTemplatPps } from '../lib/dataPps'
import type { BarisPps, RekodDataPps } from '../lib/dataPps'
import { SENARAI_KUMPULAN_NEGERI } from '../lib/kumpulanNegeri'
import { useNegeriTetap } from '../hooks/useNegeriTetap'
import { Toast } from './Toast'
import { ConfirmModal } from './ConfirmModal'
import type { ToastState } from './Toast'

// Pengurusan PPS > "Data PPS": master list of PPS (location + capacity), filled by Excel upload.
// An uploaded row with the same state + name replaces the existing one.

const SAIZ_PAPAR = 100
const selectClass =
  'h-9 rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-700 outline-none focus:border-emerald-600'
const nombor = (n: number) => n.toLocaleString('ms-MY')
const kad = 'rounded-2xl border border-white/60 bg-white/40 shadow-lg backdrop-blur-md'

export function DataPps() {
  const negeriTetap = useNegeriTetap()
  const [senarai, setSenarai] = useState<RekodDataPps[]>([])
  const [loading, setLoading] = useState(true)
  const [carian, setCarian] = useState('')
  const [tapisNegeri, setTapisNegeri] = useState('')
  const [had, setHad] = useState(SAIZ_PAPAR)
  const [pratonton, setPratonton] = useState<BarisPps[] | null>(null)
  const [namaFail, setNamaFail] = useState('')
  const [ralat, setRalat] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)
  const [hendakPadam, setHendakPadam] = useState<RekodDataPps | null>(null)
  const [memadam, setMemadam] = useState(false)

  const muat = useCallback(async () => {
    try {
      const data = await ambilSemua<RekodDataPps>(() =>
        supabase.from('pps_data').select('*').order('negeri').order('nama').order('id'),
      )
      setSenarai(data)
    } catch {
      setToast({ type: 'error', message: 'Gagal memuatkan data PPS. Semak sambungan internet anda.' })
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    muat()
  }, [muat])

  useEffect(() => {
    setHad(SAIZ_PAPAR)
  }, [carian, tapisNegeri])

  const ditapis = useMemo(() => {
    const c = carian.trim().toLowerCase()
    return senarai.filter(
      (p) =>
        (!tapisNegeri || p.negeri === tapisNegeri) &&
        (!c || p.nama.toLowerCase().includes(c) || (p.daerah ?? '').toLowerCase().includes(c)),
    )
  }, [senarai, carian, tapisNegeri])

  const adaKoordinat = senarai.filter((p) => p.latitude != null).length
  const jumlahKapasiti = senarai.reduce((n, p) => n + (p.kapasiti ?? 0), 0)

  async function pilihFail(e: ChangeEvent<HTMLInputElement>) {
    const fail = e.target.files?.[0]
    e.target.value = ''
    if (!fail) return
    setRalat('')
    setPratonton(null)
    const hasil = await bacaDataPps(fail, negeriTetap)
    if ('ralat' in hasil) {
      setRalat(hasil.ralat)
      return
    }
    setNamaFail(fail.name)
    setPratonton(hasil.baris)
  }

  const sah = (pratonton ?? []).filter((b) => !b.ralat)
  const bilRalat = (pratonton?.length ?? 0) - sah.length

  async function simpan() {
    if (sah.length === 0) return
    setMenyimpan(true)
    setRalat('')
    const masa = new Date().toISOString()
    for (let i = 0; i < sah.length; i += 500) {
      const kepingan = sah
        .slice(i, i + 500)
        .map(({ nama, negeri, daerah, mukim, latitude, longitude, kapasiti, catatan }) => ({
          nama,
          negeri,
          daerah,
          mukim,
          latitude,
          longitude,
          kapasiti,
          catatan,
          dikemaskini_pada: masa,
        }))
      const { error } = await supabase.from('pps_data').upsert(kepingan, { onConflict: 'negeri,kunci' })
      if (error) {
        setRalat(
          `Gagal menyimpan (baris ${i + 1}–${i + kepingan.length}). Sebahagian mungkin sudah disimpan; muat naik semula fail yang sama selamat dilakukan.`,
        )
        setMenyimpan(false)
        return
      }
    }
    setMenyimpan(false)
    setToast({ type: 'success', message: `${sah.length} PPS disimpan.` })
    setPratonton(null)
    setNamaFail('')
    muat()
  }

  async function padam() {
    if (!hendakPadam) return
    setMemadam(true)
    const { error } = await supabase.from('pps_data').delete().eq('id', hendakPadam.id)
    setMemadam(false)
    if (error) {
      setToast({ type: 'error', message: 'Gagal memadam PPS. Sila cuba lagi.' })
      return
    }
    setSenarai((s) => s.filter((p) => p.id !== hendakPadam.id))
    setHendakPadam(null)
    setToast({ type: 'success', message: 'PPS dipadam.' })
  }

  return (
    <div>
      {/* Counters */}
      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          { label: 'PPS Berdaftar', nilai: senarai.length },
          { label: 'Ada Koordinat', nilai: adaKoordinat },
          { label: 'Jumlah Kapasiti', nilai: jumlahKapasiti },
        ].map((k) => (
          <div key={k.label} className={`${kad} px-5 py-4`}>
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{k.label}</p>
            <p className="mt-1 text-3xl font-semibold text-neutral-800">{loading ? '…' : nombor(k.nilai)}</p>
          </div>
        ))}
      </div>

      {/* Upload */}
      <div className={`${kad} mt-6 flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
        <p className="text-sm text-neutral-600">
          Muat naik Excel (Nama PPS, Negeri, Daerah, Mukim, Latitud, Longitud, Kapasiti, Catatan). PPS dengan negeri dan
          nama yang sama akan ditimpa.
          {negeriTetap ? ` Hanya negeri ${negeriTetap} diterima.` : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void muatTurunTemplatPps()}
            className="flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:border-emerald-600 hover:text-emerald-700"
          >
            <Download size={16} />
            Templat
          </button>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
            <UploadCloud size={16} />
            Muat Naik Excel
            <input type="file" accept=".xlsx,.xls" onChange={pilihFail} className="hidden" />
          </label>
        </div>
      </div>

      {ralat && <p className="mt-3 text-sm text-red-600">{ralat}</p>}

      {/* Preview before saving */}
      {pratonton && (
        <div className={`${kad} mt-4 p-4`}>
          <p className="text-sm text-neutral-700">
            <span className="font-medium">{namaFail}</span>: {sah.length} PPS sedia disimpan
            {bilRalat > 0 && <span className="font-medium text-red-600"> · {bilRalat} ralat (tidak disimpan)</span>}
          </p>
          <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-neutral-100 bg-white/70">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-3 py-2">Baris</th>
                  <th className="px-3 py-2">Nama PPS</th>
                  <th className="px-3 py-2">Negeri / Daerah</th>
                  <th className="px-3 py-2">Koordinat</th>
                  <th className="px-3 py-2">Kapasiti</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {pratonton.slice(0, 200).map((b) => (
                  <tr key={b.baris} className={`border-t border-neutral-100 ${b.ralat ? 'bg-red-50' : ''}`}>
                    <td className="px-3 py-1.5 text-neutral-400">{b.baris}</td>
                    <td className="px-3 py-1.5 font-medium">{b.nama || '—'}</td>
                    <td className="px-3 py-1.5">{[b.negeri, b.daerah].filter(Boolean).join(' / ') || '—'}</td>
                    <td className="px-3 py-1.5">
                      {b.latitude != null && b.longitude != null ? `${b.latitude}, ${b.longitude}` : '—'}
                    </td>
                    <td className="px-3 py-1.5">{b.kapasiti ?? '—'}</td>
                    <td className="px-3 py-1.5">
                      {b.ralat ? <span className="font-medium text-red-600">{b.ralat}</span> : <span className="text-emerald-700">Sah</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pratonton.length > 200 && (
            <p className="mt-1 text-xs text-neutral-400">200 baris pertama dipaparkan; semua baris sah akan disimpan.</p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button
              onClick={() => {
                setPratonton(null)
                setNamaFail('')
              }}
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
              {menyimpan ? 'Menyimpan...' : `Simpan ${sah.length} PPS`}
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className={`${kad} mt-6 flex flex-wrap items-center gap-2 px-4 py-3`}>
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            value={carian}
            onChange={(e) => setCarian(e.target.value)}
            placeholder="Cari nama PPS atau daerah..."
            className={`${selectClass} w-full pl-9`}
          />
        </div>
        {!negeriTetap && (
          <select value={tapisNegeri} onChange={(e) => setTapisNegeri(e.target.value)} className={selectClass}>
            <option value="">Semua Negeri</option>
            {SENARAI_KUMPULAN_NEGERI.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* List */}
      {!loading && ditapis.length === 0 ? (
        <div className={`${kad} mt-4 flex flex-col items-center gap-2 py-12 text-sm text-neutral-400`}>
          <Inbox size={28} />
          {senarai.length === 0 ? 'Belum ada data PPS. Muat naik fail Excel untuk bermula.' : 'Tiada PPS sepadan.'}
        </div>
      ) : (
        <div className={`${kad} mt-4 overflow-x-auto`}>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Nama PPS</th>
                <th className="px-4 py-2.5">Negeri / Daerah</th>
                <th className="px-4 py-2.5 text-right">Kapasiti</th>
                <th className="px-4 py-2.5">Koordinat</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {ditapis.slice(0, had).map((p) => (
                <tr key={p.id} className="border-t border-white/60">
                  <td className="px-4 py-2 font-medium text-neutral-800">{p.nama}</td>
                  <td className="px-4 py-2 text-neutral-600">{[p.negeri, p.daerah].filter(Boolean).join(' / ')}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{p.kapasiti != null ? nombor(p.kapasiti) : '—'}</td>
                  <td className="px-4 py-2 text-xs text-neutral-500">
                    {p.latitude != null && p.longitude != null ? `${p.latitude}, ${p.longitude}` : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      onClick={() => setHendakPadam(p)}
                      title="Padam PPS"
                      aria-label={`Padam ${p.nama}`}
                      className="rounded-full p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ditapis.length > had && (
            <div className="border-t border-white/60 p-3 text-center">
              <button
                onClick={() => setHad((h) => h + SAIZ_PAPAR)}
                className="text-sm font-medium text-emerald-700 hover:underline"
              >
                Papar lagi ({nombor(ditapis.length - had)} lagi)
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={!!hendakPadam}
        title="Padam PPS"
        message={hendakPadam ? `PPS "${hendakPadam.nama}" (${hendakPadam.negeri}) akan dipadam daripada senarai data.` : ''}
        confirmLabel="Padam"
        loadingLabel="Memadam..."
        danger
        loading={memadam}
        onConfirm={padam}
        onCancel={() => setHendakPadam(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}