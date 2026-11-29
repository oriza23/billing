/**
 * Badge status peer VPN Server.
 * Online = hijau, terputus = merah, dinonaktifkan = abu-abu. Titik kecil dipakai di samping
 * teks supaya status tetap terbaca tanpa mengandalkan warna saja (aksesibilitas).
 */
const STYLES = {
  online: ['Online', 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300', 'bg-emerald-500'],
  offline: ['Offline', 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300', 'bg-rose-500'],
  disabled: ['Nonaktif', 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-gray-300', 'bg-slate-400'],
}

export default function PeerStatusBadge({ enabled = true, online = false }) {
  const key = !enabled ? 'disabled' : online ? 'online' : 'offline'
  const [label, badgeClass, dotClass] = STYLES[key]
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${badgeClass}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
      {label}
    </span>
  )
}
