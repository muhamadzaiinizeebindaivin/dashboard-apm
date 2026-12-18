import { SENARAI_KUMPULAN_NEGERI, kumpulanNegeri } from './kumpulanNegeri'

// Small helpers shared by the Excel imports (vehicles, PPS data)
export type Helaian = unknown[][]

export async function muatXlsx() {
  const modul: typeof import('xlsx') & { default?: typeof import('xlsx') } = await import('xlsx')
  return modul.default ?? modul
}

// "Nombor Plat" / "nombor_plat" / "NOMBOR  PLAT" all become "nomborplat"
export const kunciLajur = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

export const teks = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()

// Sheet 1 as rows (blank rows kept, so index + 1 = the Excel row number)
export async function bacaHelaianPertama(fail: File, had: number): Promise<Helaian | { ralat: string }> {
  if (!/\.xlsx?$/i.test(fail.name)) return { ralat: 'Sila muat naik fail Excel (.xlsx).' }
  if (fail.size > 5 * 1024 * 1024) return { ralat: 'Fail melebihi 5 MB.' }
  const XLSX = await muatXlsx()
  try {
    const wb = XLSX.read(await fail.arrayBuffer(), { type: 'array', sheetRows: had + 10 })
    const helaian = wb.Sheets[wb.SheetNames[0]]
    if (!helaian) return { ralat: 'Fail Excel kosong.' }
    return XLSX.utils.sheet_to_json<unknown[]>(helaian, { header: 1, blankrows: true, defval: '' })
  } catch {
    return { ralat: 'Fail tidak dapat dibaca. Pastikan fail tidak rosak atau dilindungi kata laluan.' }
  }
}

// Header row = first of the top 10 rows holding every required column (any of its aliases)
export function cariTajuk(rows: Helaian, wajib: string[][]) {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const tajuk = rows[i].map(kunciLajur)
    if (wajib.every((alias) => alias.some((a) => tajuk.includes(a)))) return { indeks: i, tajuk }
  }
  return null
}

export const indeksLajur = (tajuk: string[], alias: string[]) => tajuk.findIndex((t) => alias.includes(t))

// KL / Putrajaya / Labuan -> "Wilayah Persekutuan"; null when the state is unknown
export function padanNegeri(mentah: string): string | null {
  const langsung = SENARAI_KUMPULAN_NEGERI.find((n) => kunciLajur(n) === kunciLajur(mentah))
  if (langsung) return langsung
  const wp = ['Kuala Lumpur', 'Putrajaya', 'Labuan'].find((n) => kunciLajur(n) === kunciLajur(mentah))
  return wp ? kumpulanNegeri(wp) : null
}

export async function simpanTemplat(nama: string, helaian: string, baris: (string | number)[][], lebar: number[]) {
  const XLSX = await muatXlsx()
  const ws = XLSX.utils.aoa_to_sheet(baris)
  ws['!cols'] = lebar.map((wch) => ({ wch }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, helaian)
  XLSX.writeFile(wb, nama)
}