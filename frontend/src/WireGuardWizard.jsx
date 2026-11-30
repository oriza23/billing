import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, KeyRound, Loader2, Network, Radio, Shield } from 'lucide-react'
import Swal from 'sweetalert2'
import api from './api/axios.js'
import { fireError, fireSuccess } from './swals.js'
import { showVpnScriptModal } from './vpnScript.js'

const WIZARD_API = '/sistem/vpn/wireguard'

const CARD = 'rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900'
const LABEL = 'text-xs font-bold text-slate-600 dark:text-gray-400'
const INPUT = 'h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-slate-800 outline-none transition-colors placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 dark:border-slate-600 dark:bg-slate-950 dark:text-gray-100'
const MONO = ' font-mono text-[13px]'
const BTN = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold shadow-sm transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50'
const BTN_PRIMARY = `${BTN} bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500/40`
const BTN_SUCCESS = `${BTN} bg-emerald-600 text-white hover:bg-emerald-700 focus:ring-emerald-500/40`
const BTN_NEUTRAL = `${BTN} border border-gray-300 bg-white text-slate-700 hover:bg-gray-50 dark:border-slate-600 dark:bg-slate-800 dark:text-gray-200`

function StepBadge({ n, active, done }) {
  const cls = done
    ? 'bg-emerald-600 text-white'
    : active
      ? 'bg-blue-600 text-white'
      : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-gray-300'
  return (
    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${cls}`} aria-hidden="true">
      {done ? <Check size={16} /> : n}
    </span>
  )
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{hint}</span>}
    </label>
  )
}

export default function WireGuardWizard({ onConfigChanged }) {
  const [wizard, setWizard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [test, setTest] = useState(null)
  const [form, setForm] = useState({
    router_name: '',
    wizard_mikrotik_address: '',
    endpoint: '',
    address: '10.10.99.2/24',
    allowed_ips: '10.10.99.0/24',
    server_public_key: '',
    listen_port: '3447',
    keepalive: '15',
    mtu: '',
    hub_chr: true,
    private_key: '',
    preshared_key: '',
  })

  const load = useCallback(async () => {
    try {
      const res = await api.get(`${WIZARD_API}/wizard`)
      const w = res.data?.wizard || {}
      setWizard(w)
      setForm((prev) => ({
        ...prev,
        router_name: w.wizard_router_name || prev.router_name,
        wizard_mikrotik_address: w.wizard_mikrotik_address || w.mikrotik_tunnel_suggest || prev.wizard_mikrotik_address,
        endpoint: w.endpoint || prev.endpoint,
        address: w.address || prev.address,
        allowed_ips: w.allowed_ips || prev.allowed_ips,
        listen_port: String(w.listen_port || prev.listen_port),
        hub_chr: w.hub_chr !== false,
      }))
    } catch (err) {
      fireError({ title: 'Wizard', text: err.response?.data?.message || 'Gagal memuat wizard.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const stage2Done = Boolean(wizard?.stage2_done)
  const stage4Unlocked = Boolean(wizard?.stage4_unlocked)

  async function copyStage1() {
    setBusy(true)
    try {
      const res = await api.post(`${WIZARD_API}/wizard/stage1/script`, {
        router_name: form.router_name,
        wizard_mikrotik_address: form.wizard_mikrotik_address,
        endpoint: form.endpoint,
        wizard_hub_chr: form.hub_chr,
        mtu: form.mtu || undefined,
      })
      await showVpnScriptModal({
        title: 'Tahap 1 — Buat Interface WireGuard (MikroTik)',
        subtitle: 'Tempel di terminal RouterOS v7. Salin public key yang muncul ke Tahap 2.',
        body: res.data,
      })
    } catch (err) {
      fireError({ title: 'Script Tahap 1', text: err.response?.data?.message || 'Gagal.' })
    } finally {
      setBusy(false)
    }
  }

  async function activateStage2(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await api.post(`${WIZARD_API}/wizard/stage2/activate`, {
        ...form,
        wizard_router_name: form.router_name,
        listen_port: Number(form.listen_port),
        keepalive: Number(form.keepalive) || 15,
        wizard_hub_chr: form.hub_chr,
      })
      setWizard(res.data.wizard)
      await fireSuccess({ title: 'Tahap 2 selesai', text: res.data.message || 'Peer VPS aktif.' })
      onConfigChanged?.(res.data.profiles)
      await load()
    } catch (err) {
      fireError({ title: 'Tahap 2', text: err.response?.data?.message || 'Gagal menyimpan.' })
    } finally {
      setBusy(false)
    }
  }

  async function copyStage3() {
    setBusy(true)
    try {
      const res = await api.get(`${WIZARD_API}/wizard/stage3/script`)
      await showVpnScriptModal({
        title: 'Tahap 3 — Tambah Peer VPS di MikroTik',
        subtitle: 'Terapkan setelah Tahap 2. Lalu gunakan tombol tes koneksi di bawah.',
        body: res.data,
      })
    } catch (err) {
      fireError({ title: 'Script Tahap 3', text: err.response?.data?.message || 'Gagal.' })
    } finally {
      setBusy(false)
    }
  }

  async function runTest() {
    setBusy(true)
    setTest(null)
    try {
      const res = await api.post(`${WIZARD_API}/test-connection`)
      setTest(res.data)
      if (res.data.connected) {
        await load()
      }
    } catch (err) {
      fireError({ title: 'Tes koneksi', text: err.response?.data?.message || 'Gagal.' })
    } finally {
      setBusy(false)
    }
  }

  async function copyStage4() {
    setBusy(true)
    try {
      const res = await api.get(`${WIZARD_API}/wizard/stage4/script`)
      await showVpnScriptModal({
        title: 'Tahap 4 — RADIUS & Incoming CoA',
        subtitle: 'NAS secret sudah disinkronkan ke FreeRADIUS billing.',
        body: res.data,
      })
    } catch (err) {
      fireError({ title: 'Script Tahap 4', text: err.response?.data?.message || 'Gagal.' })
    } finally {
      setBusy(false)
    }
  }

  async function keygen() {
    try {
      const res = await api.post('/sistem/vpn/wg/keygen')
      setForm((f) => ({ ...f, private_key: res.data.private_key }))
    } catch (err) {
      fireError({ title: 'Keygen', text: err.response?.data?.message || 'Gagal.' })
    }
  }

  if (loading) {
    return <p className="mt-4 text-sm text-slate-500">Memuat wizard WireGuard…</p>
  }

  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm text-slate-600 dark:text-gray-300">
        Ikuti empat tahap berurutan: interface MikroTik → public key di web → peer + ping → RADIUS.
      </p>

      <div className={`${CARD} space-y-4`}>
        <div className="flex items-start gap-3">
          <StepBadge n={1} active done={false} />
          <div className="min-w-0 flex-1 space-y-3">
            <h3 className="m-0 text-base font-bold text-slate-900 dark:text-gray-100">Tahap 1 — Buat interface di MikroTik</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Nama router / peer" hint="Label internal, mis. CHR-Kantor">
                <input className={INPUT} value={form.router_name} onChange={(e) => setForm({ ...form, router_name: e.target.value })} placeholder="chr-pusat" />
              </Field>
              <Field label="IP tunnel MikroTik" hint="Biasanya .1 pada subnet yang sama dengan VPS (.2)">
                <input className={INPUT + MONO} value={form.wizard_mikrotik_address} onChange={(e) => setForm({ ...form, wizard_mikrotik_address: e.target.value })} placeholder="10.10.99.1/24" />
              </Field>
              <Field label="Endpoint CHR (opsional)" hint="Untuk rule firewall UDP ke CHR (mode Hub). Contoh: 203.0.113.10:51820" className="md:col-span-2">
                <input className={INPUT} value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} placeholder="ip-atau-domain:51820" spellCheck={false} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={form.hub_chr} onChange={(e) => setForm({ ...form, hub_chr: e.target.checked })} />
              Mode Hub CHR (VPS juga menembak ke CHR)
            </label>
            <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={copyStage1}>
              <Copy size={16} aria-hidden="true" />
              Salin Script Tahap 1
            </button>
          </div>
        </div>
      </div>

      <div className={`${CARD} space-y-4`}>
        <div className="flex items-start gap-3">
          <StepBadge n={2} active={!stage2Done} done={stage2Done} />
          <form className="min-w-0 flex-1 space-y-3" onSubmit={activateStage2}>
            <h3 className="m-0 text-base font-bold text-slate-900 dark:text-gray-100">Tahap 2 — Public Key MikroTik & aktifkan peer VPS</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Public Key MikroTik (dari Tahap 1)" className="md:col-span-2">
                <input className={INPUT + MONO} required value={form.server_public_key} onChange={(e) => setForm({ ...form, server_public_key: e.target.value })} placeholder="44 karakter base64…" spellCheck={false} />
              </Field>
              <Field label="IP tunnel VPS (billing)">
                <input className={INPUT + MONO} required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </Field>
              <Field label="Listen port UDP VPS" hint="Tetap (default 3447), dibuka di UFW">
                <input className={INPUT + MONO} inputMode="numeric" value={form.listen_port} onChange={(e) => setForm({ ...form, listen_port: e.target.value })} />
              </Field>
              <Field label="Endpoint CHR (VPS → CHR)" className="md:col-span-2">
                <input className={INPUT} required value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} spellCheck={false} />
              </Field>
              <Field label="Allowed IPs / subnet" className="md:col-span-2">
                <input className={INPUT} required value={form.allowed_ips} onChange={(e) => setForm({ ...form, allowed_ips: e.target.value })} />
              </Field>
              <Field label="Private Key VPS" className="md:col-span-2">
                <div className="flex gap-2">
                  <input className={`${INPUT}${MONO} flex-1`} type="password" value={form.private_key} onChange={(e) => setForm({ ...form, private_key: e.target.value })} placeholder="Generate atau tempel" spellCheck={false} autoComplete="new-password" />
                  <button type="button" className={BTN_NEUTRAL} onClick={keygen}>
                    <KeyRound size={16} aria-hidden="true" />
                    Generate
                  </button>
                </div>
              </Field>
            </div>
            {wizard?.vps_public_ip && (
              <p className="text-xs text-slate-500">
                IP publik VPS terdeteksi: <span className="font-mono">{wizard.vps_public_ip}</span>
              </p>
            )}
            <button type="submit" className={BTN_SUCCESS} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Shield size={16} aria-hidden="true" />}
              Simpan Public Key & Aktifkan Peer
            </button>
          </form>
        </div>
      </div>

      <div className={`${CARD} space-y-4 ${!stage2Done ? 'opacity-60' : ''}`}>
        <div className="flex items-start gap-3">
          <StepBadge n={3} active={stage2Done && !stage4Unlocked} done={stage4Unlocked} />
          <div className="min-w-0 flex-1 space-y-3">
            <h3 className="m-0 text-base font-bold text-slate-900 dark:text-gray-100">Tahap 3 — Peer MikroTik & verifikasi ping</h3>
            {!stage2Done ? (
              <p className="text-sm text-amber-800 dark:text-amber-200">Selesaikan Tahap 2 terlebih dahulu.</p>
            ) : (
              <>
                <div className="rounded-lg bg-slate-50 p-3 text-xs font-mono text-slate-700 dark:bg-slate-800 dark:text-gray-200">
                  VPS: {wizard?.vps_public_key?.slice(0, 20)}… @ {wizard?.vps_public_ip}:{wizard?.vps_listen_port}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={copyStage3}>
                    <Copy size={16} aria-hidden="true" />
                    Salin Script Tahap 3
                  </button>
                  <button type="button" className={BTN_SUCCESS} disabled={busy} onClick={runTest}>
                    <Network size={16} aria-hidden="true" />
                    Tes Koneksi & Ping Tunnel
                  </button>
                </div>
                {test && (
                  <div className={`rounded-lg border p-3 text-sm ${test.connected ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200'}`}>
                    <p className="m-0 font-bold">{test.connected ? 'Tersambung' : 'Belum tersambung'}</p>
                    <p className="m-0 mt-1">{test.message}</p>
                    <p className="m-0 mt-1 text-xs">Handshake: {test.handshake} · Latency: {test.latencyMs ?? '-'} ms · Loss: {test.packetLoss ?? '-'}%</p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className={`${CARD} space-y-4 ${!stage4Unlocked ? 'opacity-60' : ''}`}>
        <div className="flex items-start gap-3">
          <StepBadge n={4} active={stage4Unlocked} done={false} />
          <div className="min-w-0 flex-1 space-y-3">
            <h3 className="m-0 text-base font-bold text-slate-900 dark:text-gray-100">Tahap 4 — RADIUS & Incoming CoA</h3>
            {!stage4Unlocked ? (
              <p className="text-sm text-amber-800 dark:text-amber-200">Selesaikan tes ping WireGuard pada Tahap 3 terlebih dahulu.</p>
            ) : (
              <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={copyStage4}>
                <Radio size={16} aria-hidden="true" />
                Salin Script Tahap 4 (RADIUS)
              </button>
            )}
          </div>
        </div>
      </div>

    </div>
  )
}