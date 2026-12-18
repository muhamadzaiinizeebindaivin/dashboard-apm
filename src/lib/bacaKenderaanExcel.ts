import { JENIS_KENDERAAN, KEADAAN_LIST } from './kenderaanVisual'
import { bacaHelaianPertama, cariTajuk, indeksLajur, kunciLajur, padanNegeri, simpanTemplat, teks } from './xlsxBantu'

export type BarisKenderaan = {
  baris: number // Excel row number
  nama_kenderaan: string
  nombor_plat: string
  jenis_kenderaan: string
  keadaan: string
  keterangan_kerosakan: string | null
  negeri: string
  daerah: string
  ralat: string | null
}

const HAD_BARIS = 2000

// Accepted column names (spaces, case and punctuation ignored)
const ALIAS = {
  nama: ['namakenderaan', 'nama', 'kenderaan', 'model'],
  plat: ['nomborplat', 'noplat', 'plat', 'nodaftar', 'nomborpendaftaran'],
  jenis: ['jenis', 'jeniskenderaan'],
  keadaan: ['keadaan', 'status'],
  keterangan: ['keterangan', 'keterangankerosakan', 'catatan', 'sebab'],
  negeri: ['negeri'],
  daerah: ['daerah'],
}

const PETA_JENIS: Record<string, string> = { '4x4': '4wd', motosikal: 'motorsikal', bot: 'marin' }
for (const j of JENIS_KENDERAAN) {
  PETA_JENIS[kunciLajur(j.value)] = j.value
  PETA_JENIS[kunciLajur(j.label)] = j.value
}
const PETA_KEADAAN: Record<string, string> = {}
for (const k of KEADAAN_LIST) {
  PETA_KEADAAN[kunciLajur(k.value)] = k.value
  PETA_KEADAAN[kunciLajur(k.label)] = k.value
}

// `negeriTetap`: a PKON can only import their own state
export async function bacaKenderaanExcel(
  fail: File,
  negeriTetap: string | null,
): Promise<{ baris: BarisKenderaan[] } | { ralat: string }> {
  const rows = await bacaHelaianPertama(fail, HAD_BARIS)
  if (!Array.isArray(rows)) return rows

  const tajuk = cariTajuk(rows, [ALIAS.plat, ALIAS.jenis])
  if (!tajuk) return { ralat: 'Lajur "Nombor Plat" dan "Jenis" tidak dijumpai. Sila guna templat.' }
  const idx = {
    nama: indeksLajur(tajuk.tajuk, ALIAS.nama),
    plat: indeksLajur(tajuk.tajuk, ALIAS.plat),
    jenis: indeksLajur(tajuk.tajuk, ALIAS.jenis),
    keadaan: indeksLajur(tajuk.tajuk, ALIAS.keadaan),
    keterangan: indeksLajur(tajuk.tajuk, ALIAS.keterangan),
    negeri: indeksLajur(tajuk.tajuk, ALIAS.negeri),
    daerah: indeksLajur(tajuk.tajuk, ALIAS.daerah),
  }
  const sel = (r: unknown[], x: number) => (x >= 0 ? teks(r[x]) : '')

  const dilihat = new Set<string>()
  const baris: BarisKenderaan[] = []
  for (let n = tajuk.indeks + 1; n < rows.length && baris.length < HAD_BARIS; n++) {
    const r = rows[n]
    if (r.every((c) => teks(c) === '')) continue

    const plat = sel(r, idx.plat).toUpperCase()
    const nama = sel(r, idx.nama)
    const jenis = PETA_JENIS[kunciLajur(sel(r, idx.jenis))]
    const keadaan = PETA_KEADAAN[kunciLajur(sel(r, idx.keadaan))]
    const negeriMentah = sel(r, idx.negeri)
    const negeriFail = negeriMentah ? padanNegeri(negeriMentah) : null
    const negeri = negeriTetap ?? negeriFail
    const daerah = sel(r, idx.daerah)

    let ralat: string | null = null
    if (!plat) ralat = 'Nombor plat kosong'
    else if (!nama) ralat = 'Nama kenderaan kosong'
    else if (!jenis) ralat = `Jenis tidak dikenali: "${sel(r, idx.jenis)}"`
    else if (!keadaan) ralat = 'Keadaan mesti Baik / Selenggara / Rosak'
    else if (negeriMentah && !negeriFail) ralat = `Negeri tidak dikenali: "${negeriMentah}"`
    else if (negeriTetap && negeriFail && negeriFail !== negeriTetap) ralat = `Bukan negeri anda (${negeriFail})`
    else if (!negeri) ralat = 'Negeri kosong'
    else if (!daerah) ralat = 'Daerah kosong'
    else if (dilihat.has(kunciLajur(plat))) ralat = 'Nombor plat berulang dalam fail'
    if (plat) dilihat.add(kunciLajur(plat))

    baris.push({
      baris: n + 1,
      nama_kenderaan: nama,
      nombor_plat: plat,
      jenis_kenderaan: jenis ?? '',
      keadaan: keadaan ?? '',
      keterangan_kerosakan: keadaan === 'baik' ? null : sel(r, idx.keterangan) || null,
      negeri: negeri ?? '',
      daerah: daerah.toUpperCase(),
      ralat,
    })
  }

  if (baris.length === 0) return { ralat: 'Tiada baris kenderaan dijumpai dalam fail.' }
  return { baris }
}

export const muatTurunTemplatKenderaan = () =>
  simpanTemplat(
    'templat-kenderaan.xlsx',
    'Kenderaan',
    [
      ['Nama Kenderaan', 'Nombor Plat', 'Jenis', 'Keadaan', 'Negeri', 'Daerah', 'Keterangan'],
      ['Toyota Hilux', 'QAA 1234 A', '4WD', 'Baik', 'Pahang', 'KUANTAN', ''],
      ['Bot Penyelamat', 'MR 0012', 'Marin', 'Selenggara', 'Sabah', 'KOTA KINABALU', 'Servis enjin'],
    ],
    [22, 16, 12, 12, 20, 20, 30],
  )