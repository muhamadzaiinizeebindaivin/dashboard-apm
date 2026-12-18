const SISI_MAKS = 1280
const KUALITI = 0.7

// Resizes (longest side 1280 px) and re-encodes as JPEG: a phone photo of 3-5 MB becomes ~100-300 KB.
// Throws when the file cannot be read as an image.
export async function mampatGambar(fail: File): Promise<Blob> {
  const url = URL.createObjectURL(fail)
  try {
    const img = new Image()
    img.src = url
    await img.decode()

    const skala = Math.min(1, SISI_MAKS / Math.max(img.naturalWidth, img.naturalHeight))
    const lebar = Math.max(1, Math.round(img.naturalWidth * skala))
    const tinggi = Math.max(1, Math.round(img.naturalHeight * skala))

    const kanvas = document.createElement('canvas')
    kanvas.width = lebar
    kanvas.height = tinggi
    const ctx = kanvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.fillStyle = '#ffffff' // transparent PNGs would turn black as JPEG
    ctx.fillRect(0, 0, lebar, tinggi)
    ctx.drawImage(img, 0, 0, lebar, tinggi)

    const blob = await new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, 'image/jpeg', KUALITI))
    if (!blob) throw new Error('toBlob')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}