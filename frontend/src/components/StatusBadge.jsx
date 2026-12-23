const STATUS_MAP = {
  active: { label: 'Aktif', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  void_requested: { label: 'Pengajuan Void', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  voided: { label: 'Void', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  instructed: { label: 'Instruksi Owner', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  paid: { label: 'Sudah Dibayar', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  pending: { label: 'Menunggu Persetujuan', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || { label: status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
