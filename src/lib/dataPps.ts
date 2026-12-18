import { bacaHelaianPertama, cariTajuk, indeksLajur, kunciLajur, padanNegeri, simpanTemplat, teks } from './xlsxBantu'
import { hurufBesar } from './normalisasi'

export type RekodDataPps = {
  id: string
  nama: string
  negeri: string
  daerah: string | null
  mukim: string | null
  latitude: number | null
  longitude: number | null
  kapasiti: number | null
  catatan: string | null
  dikemaskini_pada: string
}

export type BarisPps = Omit<RekodDataPps, 'id' | 'dikemaskini_pada'> & { baris: number; ralat: string | null }

const HAD_BARIS = 10000

const ALIAS = {
  nama: ['namapps', 'pps', 'nama', 'namapusatpemindahan', 'pusatpemindahansementara'],
  negeri: ['negeri'],
  daerah: ['daerah'],
  mukim: ['mukim'],
  lat: ['latitud', 'latitude', 'lat'],
  lng: ['longitud', 'longitude', 'long', 'lng', 'lon'],
  kapasiti: ['kapasiti', 'kapasitimaksimum', 'muatan', 'capacity'],
  catatan: ['catatan', 'keterangan', 'nota'],
}

// Rough bounds of Malaysia: catches swapped or mistyped coordinates
const LAT: [number, number] = [0.5, 7.6]
const LNG: [number, number] = [99, 120]

const nombor = (s: string) => (s === '' ? null : Number(s.replace(',', '.')))

// `negeriTetap`: a PKON can only upload their own state
export async function bacaDataPps(
  fail: File,
  negeriTetap: string | null,
): Promise<{ baris: BarisPps[] } | { ralat: string }> {
  const rows = await bacaHelaianPertama(fail, HAD_BARIS)
  if (!Array.isArray(rows)) return rows

  const tajuk = cariTajuk(rows, [ALIAS.nama, ALIAS.negeri])
  if (!tajuk) return { ralat: 'Lajur "Nama PPS" dan "Negeri" tidak dijumpai. Sila guna templat.' }
  const idx = {
    nama: indeksLajur(tajuk.tajuk, ALIAS.nama),
    negeri: indeksLajur(tajuk.tajuk, ALIAS.negeri),
    daerah: indeksLajur(tajuk.tajuk, ALIAS.daerah),
    mukim: indeksLajur(tajuk.tajuk, ALIAS.mukim),
    lat: indeksLajur(tajuk.tajuk, ALIAS.lat),
    lng: indeksLajur(tajuk.tajuk, ALIAS.lng),
    kapasiti: indeksLajur(tajuk.tajuk, ALIAS.kapasiti),
    catatan: indeksLajur(tajuk.tajuk, ALIAS.catatan),
  }
  const sel = (r: unknown[], x: number) => (x >= 0 ? teks(r[x]) : '')

  const dilihat = new Set<string>()
  const baris: BarisPps[] = []
  for (let n = tajuk.indeks + 1; n < rows.length && baris.length < HAD_BARIS; n++) {
    const r = rows[n]
    if (r.every((c) => teks(c) === '')) continue

    const nama = hurufBesar(sel(r, idx.nama))
    const negeriMentah = sel(r, idx.negeri)
    const negeriFail = negeriMentah ? padanNegeri(negeriMentah) : null
    const negeri = negeriTetap ?? negeriFail
    const lat = nombor(sel(r, idx.lat))
    const lng = nombor(sel(r, idx.lng))
    const kapasiti = nombor(sel(r, idx.kapasiti))
    const kunci = `${negeri}|${kunciLajur(nama)}`

    let ralat: string | null = null
    if (!nama) ralat = 'Nama PPS kosong'
    else if (negeriMentah && !negeriFail) ralat = `Negeri tidak dikenali: "${negeriMentah}"`
    else if (negeriTetap && negeriFail && negeriFail !== negeriTetap) ralat = `Bukan negeri anda (${negeriFail})`
    else if (!negeri) ralat = 'Negeri kosong'
    else if ((lat === null) !== (lng === null)) ralat = 'Isi kedua-dua latitud dan longitud, atau kosongkan kedua-duanya'
    else if (lat !== null && lng !== null && (Number.isNaN(lat) || Number.isNaN(lng))) ralat = 'Koordinat bukan nombor'
    else if (
      lat !== null &&
      lng !== null &&
      (lat < LAT[0] || lat > LAT[1] || lng < LNG[0] || lng > LNG[1])
    )
      ralat = 'Koordinat di luar Malaysia (latitud/longitud tertukar?)'
    else if (kapasiti !== null && (!Number.isInteger(kapasiti) || kapasiti < 0))
      ralat = 'Kapasiti mesti nombor bulat (0 atau lebih)'
    else if (dilihat.has(kunci)) ralat = 'PPS berulang dalam fail (negeri + nama sama)'
    if (nama && negeri) dilihat.add(kunci)

    baris.push({
      baris: n + 1,
      nama,
      negeri: negeri ?? '',
      daerah: hurufBesar(sel(r, idx.daerah)) || null,
      mukim: hurufBesar(sel(r, idx.mukim)) || null,
      latitude: lat,
      longitude: lng,
      kapasiti,
      catatan: sel(r, idx.catatan) || null,
      ralat,
    })
  }

  if (baris.length === 0) return { ralat: 'Tiada baris PPS dijumpai dalam fail.' }
  return { baris }
}

export const muatTurunTemplatPps = () =>
  simpanTemplat(
    'templat-data-pps.xlsx',
    'Data PPS',
    [
      ['Nama PPS', 'Negeri', 'Daerah', 'Mukim', 'Latitud', 'Longitud', 'Kapasiti', 'Catatan'],
      ['SK Contoh', 'Pahang', 'KUANTAN', 'BESERAH', 3.8077, 103.326, 300, ''],
      ['Dewan Contoh', 'Sabah', 'KOTA KINABALU', '', 5.9804, 116.0735, 150, 'Dewan orang ramai'],
    ],
    [28, 20, 20, 18, 11, 11, 10, 28],
  )