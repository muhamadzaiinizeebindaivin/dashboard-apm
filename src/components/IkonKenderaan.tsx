import { JENIS_ICON, JENIS_GRADIENT } from '../lib/kenderaanVisual'

// Vehicle type as an icon on a coloured tile (instead of a photo)
export function IkonKenderaan({ jenis, className = 'h-28', saiz = 44 }: { jenis: string; className?: string; saiz?: number }) {
  const Ikon = JENIS_ICON[jenis] ?? JENIS_ICON['4wd']
  return (
    <div
      className={`flex w-full items-center justify-center bg-gradient-to-br ${
        JENIS_GRADIENT[jenis] ?? 'from-neutral-400 to-neutral-600'
      } ${className}`}
    >
      <Ikon size={saiz} className="text-white/90" strokeWidth={1.5} />
    </div>
  )
}