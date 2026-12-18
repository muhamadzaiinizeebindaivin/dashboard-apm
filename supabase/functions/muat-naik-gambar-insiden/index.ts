import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HAD_FAIL = 3
const HAD_SAIZ = 800 * 1024

const jawab = (badan: unknown, status = 200) =>
  new Response(JSON.stringify(badan), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return jawab({ error: 'Kaedah tidak dibenarkan' }, 405)

  let borang: FormData
  try {
    borang = await req.formData()
  } catch {
    return jawab({ error: 'Permintaan tidak sah' }, 400)
  }

  const id = String(borang.get('id') ?? '')
  const kod = String(borang.get('kod') ?? '')
  const fail = borang.getAll('fail').filter((f): f is File => f instanceof File)
  if (!UUID.test(id) || fail.length === 0 || fail.length > HAD_FAIL) {
    return jawab({ error: 'Permintaan tidak sah' }, 400)
  }

  // Permission is decided in SQL, as the caller (staff JWT or the public anon key + access code)
  const url = Deno.env.get('SUPABASE_URL')!
  const pengguna = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: ruang, error: ralatRuang } = await pengguna.rpc('ruang_gambar_insiden', { p_code: kod, p_id: id })
  if (ralatRuang) return jawab({ error: 'Ralat pelayan' }, 500)
  if (!ruang || ruang <= 0) return jawab({ error: 'Tidak dibenarkan' }, 403)
  if (fail.length > ruang) return jawab({ error: 'Melebihi had gambar' }, 400)

  const data: Uint8Array[] = []
  for (const f of fail) {
    if (f.size > HAD_SAIZ) return jawab({ error: 'Gambar terlalu besar' }, 413)
    const b = new Uint8Array(await f.arrayBuffer())
    // JPEG signature: the client always sends a re-encoded JPEG
    if (!(b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)) return jawab({ error: 'Hanya JPEG diterima' }, 415)
    data.push(b)
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  let bil = 0
  for (const b of data) {
    const path = `${id}/${crypto.randomUUID()}.jpg`
    const { error: e1 } = await admin.storage
      .from('insiden-gambar')
      .upload(path, b, { contentType: 'image/jpeg', upsert: false })
    if (e1) continue
    const { error: e2 } = await admin.from('insiden_gambar').insert({ insiden_id: id, path, saiz: b.length })
    if (e2) {
      await admin.storage.from('insiden-gambar').remove([path])
      continue
    }
    bil++
  }
  return jawab({ ok: bil === data.length, bil }, bil === data.length ? 200 : 500)
})