// Axis scale of the Laporan Nasional graphs (4 bands, screen and PDF): the top value is
// 4 × a round whole step, so every label is a distinct whole number
// (max 1 -> 0 1 2 3 4, max 10 -> 0 3 6 9 12, max 1500 -> 0 400 800 1200 1600),
// never repeated rounded values like 0 0 1 1 1.
export function skalaPaksi(maks: number): number {
  const kasar = Math.max(1, maks) / 4
  const asas = 10 ** Math.floor(Math.log10(kasar))
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10]) {
    const langkah = Math.round(k * asas * 1000) / 1000
    if (langkah >= kasar && Number.isInteger(langkah)) return langkah * 4
  }
  return Math.ceil(kasar) * 4
}