import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useRealtime } from './realtime'

export const HAD_GAMBAR = 3
const BUCKET = 'insiden-gambar'

// Sent after the report exists: the report is already saved if this fails
export async function muatNaikGambarInsiden(id: string, kod: string, gambar: Blob[]): Promise<boolean> {
  const borang = new FormData()
  borang.append('id', id)
  borang.append('kod', kod)
  gambar.forEach((g, i) => borang.append('fail', g, `gambar-${i + 1}.jpg`))
  const { error } = await supabase.functions.invoke('muat-naik-gambar-insiden', { body: borang })
  return !error
}

export const urlAwam = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl

// Photos of the listed insiden: { insiden id: [url, ...] }. Public (read through gambar_insiden_awam).
// Photos arrive a few seconds after the report, so it also checks again every 30 s.
export function useGambarInsiden(ids: string[]) {
  const [peta, setPeta] = useState<Record<string, string[]>>({})
  const kunci = ids.join(',')

  const muat = useCallback(async () => {
    if (!kunci) {
      setPeta({})
      return
    }
    const { data, error } = await supabase.rpc('gambar_insiden_awam', { p_ids: kunci.split(',') })
    if (error) return
    const hasil: Record<string, string[]> = {}
    for (const g of (data as { insiden_id: string; path: string }[] | null) ?? []) {
      ;(hasil[g.insiden_id] = hasil[g.insiden_id] ?? []).push(urlAwam(g.path))
    }
    setPeta(hasil)
  }, [kunci])

  useEffect(() => {
    void muat()
  }, [muat])
  useRealtime('gambar-insiden', ['insiden_gambar'], muat, { tinjau: 30_000 })

  return peta
}