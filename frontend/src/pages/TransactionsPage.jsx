import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Edit2, Ban, CheckCircle2, XCircle, FileText, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestPost, requestDelete, requestFormData, getErrorMessage } from '@/utils/request';
import { formatRupiah, formatDate, toApiDate, getUploadUrl } from '@/utils/formatters';
import DataTable from '@/components/DataTable';
import Modal from '@/components/Modal';
import AsyncSelectField from '@/components/AsyncSelectField';
import SelectField from '@/components/SelectField';
import DatePickerField from '@/components/DatePickerField';
import DateRangePicker from '@/components/DateRangePicker';
import StatusBadge from '@/components/StatusBadge';
import { confirmToast } from '@/components/ConfirmToast';

const TYPE_OPTIONS = [
  { value: '', label: 'Semua Tipe' },
  { value: 'in', label: 'Uang Masuk' },
  { value: 'out', label: 'Uang Keluar' },
];

export default function TransactionsPage() {
  const { user, isGlobalRole } = useAuth();
  const [branchOption, setBranchOption] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [dateRange, setDateRange] = useState([null, null]);

  const {
    data,
    pagination,
    page,
    setPage,
    limit,
    setLimit,
    search,
    setSearch,
    filters,
    updateFilter,
    loading,
    error,
    refetch,
  } = usePaginatedData(API_ENDPOINTS.TRANSACTIONS.LIST);

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formBranch, setFormBranch] = useState(null);
  const [formCategory, setFormCategory] = useState(null);
  const [formDate, setFormDate] = useState(new Date());
  const [formAmount, setFormAmount] = useState('');
  const [formRef, setFormRef] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formFile, setFormFile] = useState(null);

  // Void Request Modal
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [voidRow, setVoidRow] = useState(null);
  const [voidReason, setVoidReason] = useState('');

  const openCreateModal = () => {
    setEditingRow(null);
    setFormBranch(user?.branch_id ? { value: user.branch_id, label: `${user.branch_code} - ${user.branch_name}` } : null);
    setFormCategory(null);
    setFormDate(new Date());
    setFormAmount('');
    setFormRef('');
    setFormDesc('');
    setFormFile(null);
    setModalOpen(true);
  };

  const openEditModal = (row) => {
    setEditingRow(row);
    setFormBranch({ value: row.branch_id, label: `${row.branch_code} - ${row.branch_name}` });
    setFormCategory({
      value: row.category_id,
      label: `${row.category_code} - ${row.category_name}`,
      code: row.category_code,
      account_type: row.account_type,
      type: row.type,
    });
    setFormDate(new Date(`${row.trx_date}T00:00:00`));
    setFormAmount(String(row.amount));
    setFormRef(row.reference_no || '');
    setFormDesc(row.description || '');
    setFormFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const branchId = isGlobalRole ? formBranch?.value : user?.branch_id;
    if (!branchId || !formCategory?.value || !formDate || !formAmount || Number(formAmount) <= 0) {
      toast.error('Cabang, kategori, tanggal, dan nominal (> 0) wajib diisi');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('branch_id', branchId);
      fd.append('category_id', formCategory.value);
      fd.append('trx_date', toApiDate(formDate));
      fd.append('amount', formAmount);
      fd.append('reference_no', formRef);
      fd.append('description', formDesc);
      if (formFile) fd.append('proof_file', formFile);

      if (editingRow) {
        await requestFormData(API_ENDPOINTS.TRANSACTIONS.UPDATE(editingRow.id), fd, 'put');
        toast.success('Transaksi berhasil diperbarui');
      } else {
        await requestFormData(API_ENDPOINTS.TRANSACTIONS.CREATE, fd, 'post');
        toast.success('Transaksi berhasil dicatat');
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleVoidRequestSubmit = async (e) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      toast.error('Alasan void wajib diisi');
      return;
    }
    try {
      await requestPost(API_ENDPOINTS.TRANSACTIONS.REQUEST_VOID(voidRow.id), { void_reason: voidReason });
      toast.success('Pengajuan void dikirim');
      setVoidModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleApproveVoid = (row) => {
    confirmToast({
      title: 'Setujui Void Transaksi?',
      message: `Transaksi ${row.trx_no} (${formatRupiah(row.amount)}) akan di-void dan saldo rekening akan disesuaikan.`,
      confirmText: 'Ya, Void Transaksi',
      onConfirm: async () => {
        try {
          await requestPost(API_ENDPOINTS.TRANSACTIONS.APPROVE_VOID(row.id));
          toast.success('Transaksi berhasil di-void');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleRejectVoid = (row) => {
    confirmToast({
      title: 'Tolak Pengajuan Void?',
      message: `Transaksi ${row.trx_no} akan tetap aktif.`,
      confirmText: 'Tolak Void',
      variant: 'warning',
      onConfirm: async () => {
        try {
          await requestPost(API_ENDPOINTS.TRANSACTIONS.REJECT_VOID(row.id));
          toast.success('Pengajuan void ditolak');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Transaksi?',
      message: `Transaksi ${row.trx_no} (${formatRupiah(row.amount)}) akan dihapus permanen dan saldo rekening akan disesuaikan.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.TRANSACTIONS.DELETE(row.id));
          toast.success('Transaksi berhasil dihapus');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'trx_date',
      header: 'Tanggal & No. Trx',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-800">{formatDate(row.trx_date)}</p>
          <p className="text-xs text-slate-500 font-mono">{row.trx_no}</p>
        </div>
      ),
    },
    {
      key: 'branch_name',
      header: 'Cabang & Rekening',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">{row.branch_name}</p>
          <span
            className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded mt-0.5 ${
              row.account_type === 'sparepart' ? 'bg-blue-50 text-blue-700' : 'bg-indigo-50 text-indigo-700'
            }`}
          >
            {row.account_type === 'sparepart' ? 'Kas Sparepart' : 'Kas Laba & Jasa'}
          </span>
        </div>
      ),
    },
    {
      key: 'category_name',
      header: 'Kategori',
      render: (row) => (
        <div>
          <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-1.5">
            {row.category_code}
          </span>
          <span className="text-slate-800">{row.category_name}</span>
          {row.description && <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{row.description}</p>}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      render: (row) => (
        <span className={`font-bold whitespace-nowrap ${row.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}`}>
          {row.type === 'in' ? '+' : '-'} {formatRupiah(row.amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status & Petugas',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} />
          <p className="text-xs text-slate-500 mt-1">{row.user_name}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex items-center gap-1">
          {row.proof_file && (
            <a
              href={getUploadUrl(row.proof_file)}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 text-slate-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg"
              title="Lihat Bukti"
            >
              <FileText className="w-4 h-4" />
            </a>
          )}
          {row.status === 'active' && (
            <>
              <button
                type="button"
                onClick={() => openEditModal(row)}
                className="p-1.5 text-slate-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg"
                title="Edit Transaksi"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setVoidRow(row);
                  setVoidReason('');
                  setVoidModalOpen(true);
                }}
                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                title="Ajukan Void"
              >
                <Ban className="w-4 h-4" />
              </button>
            </>
          )}
          {row.status === 'void_requested' && ['owner', 'kepala_bengkel'].includes(user?.role) && (
            <>
              <button
                type="button"
                onClick={() => handleApproveVoid(row)}
                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                title="Setujui Void"
              >
                <CheckCircle2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleRejectVoid(row)}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                title="Tolak Void"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </>
          )}
          {['owner', 'kepala_bengkel', 'admin_kasir'].includes(user?.role) && (
            <button
              type="button"
              onClick={() => handleDelete(row)}
              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
              title="Hapus Transaksi"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Transaksi Kas Bengkel</h1>
          <p className="text-sm text-slate-500">
            Pencatatan uang masuk (M01-M05) & uang keluar operasional (K02). Pembayaran supplier (K01) melalui menu Bayar Supplier.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Transaksi</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {isGlobalRole && (
          <AsyncSelectField
            label="Cabang"
            endpoint={API_ENDPOINTS.BRANCHES.LIST}
            mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
            value={branchOption}
            onChange={(opt) => {
              setBranchOption(opt);
              updateFilter('branch_id', opt?.value || '');
            }}
            placeholder="Semua Cabang"
          />
        )}
        <AsyncSelectField
          label="Kategori"
          endpoint={API_ENDPOINTS.CATEGORIES.LIST}
          mapOption={(c) => ({ value: c.id, label: `${c.code} - ${c.name}` })}
          value={categoryFilter}
          onChange={(opt) => {
            setCategoryFilter(opt);
            updateFilter('category_id', opt?.value || '');
          }}
          placeholder="Semua Kategori"
        />
        <SelectField
          label="Tipe Arus Kas"
          options={TYPE_OPTIONS}
          value={filters.type || ''}
          onChange={(opt) => updateFilter('type', opt?.value || '')}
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
        searchPlaceholder="Cari no. transaksi, keterangan, kategori..."
      />

      {/* Modal Create / Edit */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRow ? `Edit Transaksi ${editingRow.trx_no}` : 'Catat Transaksi Baru'}
        subtitle="Sistem otomatis mengelompokkan saldo ke Kas Sparepart atau Kas Laba & Jasa sesuai kategori."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {isGlobalRole && (
            <AsyncSelectField
              label="Cabang"
              required
              isDisabled={Boolean(editingRow)}
              endpoint={API_ENDPOINTS.BRANCHES.LIST}
              mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
              value={formBranch}
              onChange={setFormBranch}
              placeholder="Cari & pilih cabang..."
            />
          )}

          <AsyncSelectField
            label="Kategori Transaksi"
            required
            isDisabled={Boolean(editingRow)}
            endpoint={API_ENDPOINTS.CATEGORIES.LIST}
            mapOption={(c) => ({
              value: c.id,
              label: `${c.code} - ${c.name} (${c.type === 'in' ? 'Masuk' : 'Keluar'})`,
              code: c.code,
              type: c.type,
              account_type: c.account_type,
            })}
            value={formCategory}
            onChange={setFormCategory}
            placeholder="Cari kategori (M01-M05, K02)..."
          />

          {formCategory && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              Rekening Tujuan:{' '}
              <strong className="text-brand-700">
                {formCategory.account_type === 'sparepart' ? 'Kas Sparepart' : 'Kas Laba & Jasa'}
              </strong>
              {formCategory.code === 'K01' && (
                <p className="text-amber-700 mt-1">
                  Catatan: Pembayaran supplier (K01) dilakukan oleh Kantor Pusat atas instruksi Owner.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePickerField label="Tanggal Transaksi" required selected={formDate} onChange={setFormDate} />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nominal (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="Contoh: 250000"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">No. Referensi / Nota (Opsional)</label>
            <input
              type="text"
              value={formRef}
              onChange={(e) => setFormRef(e.target.value)}
              placeholder="Contoh: INV-001"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Keterangan</label>
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="Rincian transaksi..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bukti Transaksi (JPG/PNG/PDF, maks 5MB)</label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={(e) => setFormFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-60 rounded-xl"
            >
              {saving ? 'Menyimpan...' : editingRow ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Request Void */}
      <Modal
        isOpen={voidModalOpen}
        onClose={() => setVoidModalOpen(false)}
        title="Ajukan Koreksi / Void Transaksi"
        subtitle={voidRow ? `${voidRow.trx_no} - ${formatRupiah(voidRow.amount)}` : ''}
        size="sm"
      >
        <form onSubmit={handleVoidRequestSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Alasan Void <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Jelaskan alasan koreksi/pembatalan..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVoidModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl">
              Kirim Pengajuan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
