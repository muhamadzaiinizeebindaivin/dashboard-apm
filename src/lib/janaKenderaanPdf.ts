import apmLogo from '../assets/apm-logo.png'
import { JENIS_LABEL, KEADAAN_LABEL, normalKeadaan } from './kenderaanVisual'
import type { Keadaan } from './kenderaanVisual'
import { kumpulanNegeri } from './kumpulanNegeri'
import type { KenderaanRow } from '../components/KenderaanDetailPanel'

async function muatGambar(src: string): Promise<string | null> {
  try {
    const blob = await (await fetch(src)).blob()
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

type Kiraan = { jumlah: number; baik: number; selenggara: number; rosak: number }
const kosong = (): Kiraan => ({ jumlah: 0, baik: 0, selenggara: 0, rosak: 0 })
const kira = (k: Kiraan, keadaan: Keadaan) => {
  k.jumlah++
  k[keadaan]++
}

const WARNA_KEADAAN: Record<Keadaan, [number, number, number]> = {
  baik: [4, 120, 87],
  selenggara: [180, 83, 9],
  rosak: [185, 28, 28],
}

// `negeriTetap`: PKON (own state only). null: PKOP, every state.
export async function janaKenderaanPdf(senarai: KenderaanRow[], negeriTetap: string | null) {
  const { default: JsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const logo = await muatGambar(apmLogo)

  const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const lebar = doc.internal.pageSize.getWidth()
  const tinggi = doc.internal.pageSize.getHeight()
  const margin = 14
  const akhirY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY

  // Group by state (KL / Putrajaya / Labuan together)
  const TIADA = 'Tiada negeri'
  const ikutNegeri = new Map<string, KenderaanRow[]>()
  for (const k of senarai) {
    const n = k.negeri ? kumpulanNegeri(k.negeri) : TIADA
    ikutNegeri.set(n, [...(ikutNegeri.get(n) ?? []), k])
  }
  const senaraiNegeri = [...ikutNegeri.keys()].sort((a, b) => a.localeCompare(b, 'ms'))

  // Header
  if (logo) doc.addImage(logo, 'PNG', lebar / 2 - 9, 10, 18, 18)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('SENARAI KENDERAAN LOGISTIK', lebar / 2, 35, { align: 'center' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(negeriTetap ? `Negeri: ${negeriTetap}` : 'Paparan keseluruhan (semua negeri)', lebar / 2, 41, { align: 'center' })
  doc.text(`Dijana: ${new Date().toLocaleString('ms-MY')}`, lebar / 2, 46, { align: 'center' })

  // Summary per state
  const jumlahBesar = kosong()
  const ringkasan = senaraiNegeri.map((n) => {
    const k = kosong()
    for (const v of ikutNegeri.get(n) ?? []) {
      kira(k, normalKeadaan(v.keadaan))
      kira(jumlahBesar, normalKeadaan(v.keadaan))
    }
    return [n, k.jumlah, k.baik, k.selenggara, k.rosak]
  })
  autoTable(doc, {
    startY: 51,
    head: [['Negeri', 'Jumlah', 'Baik', 'Selenggara', 'Rosak']],
    body: [
      ...ringkasan,
      [
        { content: 'JUMLAH', styles: { fontStyle: 'bold' } },
        { content: String(jumlahBesar.jumlah), styles: { fontStyle: 'bold' } },
        { content: String(jumlahBesar.baik), styles: { fontStyle: 'bold' } },
        { content: String(jumlahBesar.selenggara), styles: { fontStyle: 'bold' } },
        { content: String(jumlahBesar.rosak), styles: { fontStyle: 'bold' } },
      ],
    ],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [15, 118, 110] },
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } },
    margin: { left: margin, right: margin },
    tableWidth: 150,
  })

  // Detail per state
  for (const n of senaraiNegeri) {
    const rows = [...(ikutNegeri.get(n) ?? [])].sort(
      (a, b) => (a.daerah ?? '').localeCompare(b.daerah ?? '', 'ms') || a.nombor_plat.localeCompare(b.nombor_plat),
    )
    let y = akhirY() + 10
    if (y > tinggi - 40) {
      doc.addPage()
      y = 18
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.text(`${n} (${rows.length})`, margin, y)

    autoTable(doc, {
      startY: y + 3,
      head: [['Bil', 'Nama Kenderaan', 'Nombor Plat', 'Jenis', 'Daerah', 'Keadaan', 'Keterangan']],
      body: rows.map((k, i) => [
        i + 1,
        k.nama_kenderaan,
        k.nombor_plat,
        JENIS_LABEL[k.jenis_kenderaan] ?? k.jenis_kenderaan,
        k.daerah ?? '-',
        KEADAAN_LABEL[normalKeadaan(k.keadaan)],
        k.keterangan_kerosakan || '-',
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 118, 110] },
      columnStyles: { 0: { cellWidth: 10, halign: 'center' } },
      margin: { left: margin, right: margin },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 5) {
          const v = d.cell.raw as string
          const keadaan = (Object.keys(KEADAAN_LABEL) as Keadaan[]).find((x) => KEADAAN_LABEL[x] === v)
          if (keadaan) {
            d.cell.styles.textColor = WARNA_KEADAAN[keadaan]
            d.cell.styles.fontStyle = 'bold'
          }
        }
      },
    })
  }

  // Page numbers
  const bilHalaman = doc.getNumberOfPages()
  for (let i = 1; i <= bilHalaman; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(`Halaman ${i} / ${bilHalaman}`, lebar / 2, tinggi - 6, { align: 'center' })
  }

  const nama = (negeriTetap ?? 'semua-negeri').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  doc.save(`kenderaan-${nama}-${new Date().toISOString().slice(0, 10)}.pdf`)
}