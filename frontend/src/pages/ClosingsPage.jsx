import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Plus, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestGet, requestPost, requestDelete, getErrorMessage } from '@/utils/request';
import { formatRupiah, formatDate, toApiDate } from '@/utils/formatters';
import DataTable from '@/components/DataTable';
import Modal from '@/components/Modal';
import AsyncSelectField from '@/components/AsyncSelectField';
import SelectField from '@/components/SelectField';
import DatePickerField from '@/components/DatePickerField';
import DateRangePicker from '@/components/DateRangePicker';
import StatusBadge from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'pending', label: 'Menunggu Persetujuan' },
  { value: 'approved', label: 'Disetujui' },
  { value: 'rejected', label: 'Ditolak' },
];

export default function ClosingsPage() {
  const { user, isGlobalRole } = useAuth();
  const [branchFilter, setBranchFilter] = useState(null);
  const [dateRange, setDateRange] = useState([null, null]);

  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, filters, updateFilter, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.CLOSINGS.LIST);

  // Submit Closing Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formBranch, setFormBranch] = useState(null);
  const [closingDate, setClosingDate] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState(null);

  // Reject Modal
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectRow, setRejectRow] = useState(null);
  const [reviewNotes, setReviewNotes] = useState('');

  useEffect(() => {
    const branchId = isGlobalRole ? formBranch?.value : user?.branch_id;
    if (!modalOpen || !branchId || !closingDate) {
      setPreview(null);
      return;
    }
    requestGet(API_ENDPOINTS.CLOSINGS.PREVIEW, {
      branch_id: branchId,
      closing_date: toApiDate(closingDate),
    })
      .then((res) => setPreview(res.data))
      .catch(() => setPreview(null));
  }, [modalOpen, formBranch, closingDate, isGlobalRole, user?.branch_id]);

  const handleCreateClosing = async (e) => {
    e.preventDefault();
    const branchId = isGlobalRole ? formBranch?.value : user?.branch_id;
    if (!branchId || !closingDate) {
      toast.error('Cabang dan tanggal closing wajib diisi');
      return;
    }
    setSaving(true);
    try {
      await requestPost(API_ENDPOINTS.CLOSINGS.CREATE, {
        branch_id: branchId,
        closing_date: toApiDate(closingDate),
        notes,
      });
      toast.success('Closing harian berhasil diajukan');
      setModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = (row) => {
    confirmToast({
      title: 'Setujui Closing Harian?',
      message: `Closing ${row.branch_name} tanggal ${formatDate(row.closing_date)} akan disetujui.`,
      confirmText: 'Ya, Setujui',
      variant: 'info',
      onConfirm: async () => {
        try {
          await requestPost(API_ENDPOINTS.CLOSINGS.APPROVE(row.id), { review_notes: 'Disetujui' });
          toast.success('Closing harian disetujui');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!reviewNotes.trim()) {
      toast.error('Catatan penolakan wajib diisi');
      return;
    }
    try {
      await requestPost(API_ENDPOINTS.CLOSINGS.REJECT(rejectRow.id), { review_notes: reviewNotes });
      toast.success('Closing harian ditolak');
      setRejectOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Data Closing Harian?',
      message: `Data closing Cabang ${row.branch_name} tanggal ${formatDate(row.closing_date)} akan dihapus permanen.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.CLOSINGS.DELETE(row.id));
          toast.success('Data closing harian berhasil dihapus');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'closing_date',
      header: 'Tanggal & Cabang',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-800">{formatDate(row.closing_date)}</p>
          <p className="text-xs text-slate-500">Cabang {row.branch_name}</p>
        </div>
      ),
    },
    {
      key: 'cashflow',
      header: 'Arus Kas Hari Itu',
      render: (row) => (
        <div className="text-xs space-y-0.5">
          <p className="text-emerald-600 font-semibold">Masuk: +{formatRupiah(row.total_in)}</p>
          <p className="text-rose-600 font-semibold">Keluar: -{formatRupiah(row.total_out)}</p>
          <p className="text-slate-500">{row.trx_count} transaksi</p>
        </div>
      ),
    },
    {
      key: 'balances',
      header: 'Saldo Akhir Rekening',
      render: (row) => (
        <div className="text-xs space-y-0.5">
          <p className="text-blue-700 font-medium">Sparepart: {formatRupiah(row.sparepart_balance)}</p>
          <p className="text-amber-700 font-medium">Laba: {formatRupiah(row.laba_balance)}</p>
          <p className="text-indigo-700 font-medium">Jasa: {formatRupiah(row.jasa_balance)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Pemeriksa',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} />
          <p className="text-[11px] text-slate-500 mt-1">Pengaju: {row.submitted_by_name}</p>
          {row.reviewed_by_name && <p className="text-[11px] text-slate-500">Pemeriksa: {row.reviewed_by_name}</p>}
          {row.review_notes && <p className="text-[11px] text-slate-600 italic mt-0.5">"{row.review_notes}"</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => {
        const canReview = row.status === 'pending' && ['kepala_bengkel', 'owner'].includes(user?.role);
        const canDelete =
          user?.role === 'owner' ||
          (['kepala_bengkel', 'admin_kasir'].includes(user?.role) && row.status !== 'approved');

        if (!canReview && !canDelete) {
          return <span className="text-xs text-slate-400">-</span>;
        }

        return (
          <div className="flex items-center gap-1.5">
            {canReview && (
              <>
                <button
                  type="button"
                  onClick={() => handleApprove(row)}
                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Setujui</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectRow(row);
                    setReviewNotes('');
                    setRejectOpen(true);
                  }}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Tolak</span>
                </button>
              </>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => handleDelete(row)}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                title="Hapus Closing"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Closing Harian Bengkel</h1>
          <p className="text-sm text-slate-500">Pengajuan closing harian cabang dan pemeriksaan oleh Kepala Bengkel.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormBranch(user?.branch_id ? { value: user.branch_id, label: `${user.branch_code} - ${user.branch_name}` } : null);
            setClosingDate(new Date());
            setNotes('');
            setModalOpen(true);
          }}
          className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajukan Closing</span>
        </button>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {isGlobalRole && (
          <AsyncSelectField
            label="Cabang"
            endpoint={API_ENDPOINTS.BRANCHES.LIST}
            mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
            value={branchFilter}
            onChange={(opt) => {
              setBranchFilter(opt);
              updateFilter('branch_id', opt?.value || '');
            }}
            placeholder="Semua Cabang"
          />
        )}
        <SelectField
          label="Status Closing"
          options={STATUS_OPTIONS}
          value={filters.status || ''}
          onChange={(opt) => updateFilter('status', opt?.value || '')}
        />
        <DateRangePicker
          label="Rentang Tanggal"
          startDate={dateRange[0]}
          endDate={dateRange[1]}
          onChange={(update) => {
            setDateRange(update);
            updateFilter('start_date', toApiDate(update[0]));
            updateFilter('end_date', toApiDate(update[1] || update[0]));
          }}
        />
      </div>

      <DataTable
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        pagination={pagination}
        search={search}
        onSearchChange={setSearch}
        onPageChange={setPage}
        onLimitChange={setLimit}
        onRetry={refetch}
        searchPlaceholder="Cari cabang, pengaju, catatan..."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Ajukan Closing Harian">
        <form onSubmit={handleCreateClosing} className="space-y-4">
          {isGlobalRole && (
            <AsyncSelectField
              label="Cabang"
              required
              endpoint={API_ENDPOINTS.BRANCHES.LIST}
              mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
              value={formBranch}
              onChange={setFormBranch}
              placeholder="Pilih cabang..."
            />
          )}
          <DatePickerField label="Tanggal Closing" required selected={closingDate} onChange={setClosingDate} />

          {preview && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Ringkasan Sistem ({preview.trx_count} Transaksi)</p>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Masuk Hari Ini:</span>
                <span className="font-semibold text-emerald-600">+{formatRupiah(preview.total_in)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Keluar Hari Ini:</span>
                <span className="font-semibold text-rose-600">-{formatRupiah(preview.total_out)}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between">
                <span className="text-slate-600">Saldo Kas Sparepart:</span>
                <span className="font-bold text-blue-700">{formatRupiah(preview.sparepart_balance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Saldo Kas Laba:</span>
                <span className="font-bold text-amber-700">{formatRupiah(preview.laba_balance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Saldo Kas Jasa:</span>
                <span className="font-bold text-indigo-700">{formatRupiah(preview.jasa_balance)}</span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Catatan Closing</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Uang fisik sesuai dengan catatan kasir..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl">
              {saving ? 'Mengirim...' : 'Ajukan Closing'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={rejectOpen} onClose={() => setRejectOpen(false)} title="Tolak Closing Harian" size="sm">
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Alasan Penolakan <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Jelaskan selisih atau alasan penolakan..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl">
              Tolak Closing
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
