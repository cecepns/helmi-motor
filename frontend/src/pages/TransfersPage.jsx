import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Ban, FileText, ArrowRight, Trash2 } from 'lucide-react';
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

const ACCOUNT_TYPE_OPTIONS = [
  { value: 'sparepart', label: 'Kas Sparepart' },
  { value: 'laba_jasa', label: 'Kas Laba & Jasa' },
];

export default function TransfersPage() {
  const { user, isGlobalRole } = useAuth();
  const [branchFilter, setBranchFilter] = useState(null);
  const [dateRange, setDateRange] = useState([null, null]);

  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, updateFilter, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.TRANSFERS.LIST);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formBranch, setFormBranch] = useState(null);
  const [fromType, setFromType] = useState('sparepart');
  const [toType, setToType] = useState('laba_jasa');
  const [transferDate, setTransferDate] = useState(new Date());
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [proofFile, setProofFile] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const branchId = isGlobalRole ? formBranch?.value : user?.branch_id;
    if (!branchId || !fromType || !toType || fromType === toType || !amount || Number(amount) <= 0 || !transferDate) {
      toast.error('Cabang, rekening asal & tujuan yang berbeda, tanggal, dan nominal (> 0) wajib diisi');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('branch_id', branchId);
      fd.append('from_account_type', fromType);
      fd.append('to_account_type', toType);
      fd.append('transfer_date', toApiDate(transferDate));
      fd.append('amount', amount);
      fd.append('notes', notes);
      if (proofFile) fd.append('proof_file', proofFile);

      await requestFormData(API_ENDPOINTS.TRANSFERS.CREATE, fd, 'post');
      toast.success('Transfer internal berhasil dicatat');
      setModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = (row) => {
    confirmToast({
      title: 'Batalkan Transfer Internal?',
      message: `Transfer ${row.transfer_no} sebesar ${formatRupiah(row.amount)} akan di-void dan saldo kedua rekening dikembalikan.`,
      confirmText: 'Ya, Void Transfer',
      onConfirm: async () => {
        try {
          await requestPost(API_ENDPOINTS.TRANSFERS.VOID(row.id));
          toast.success('Transfer berhasil di-void');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Transfer Internal?',
      message: `Transfer ${row.transfer_no} sebesar ${formatRupiah(row.amount)} akan dihapus permanen dan saldo kedua rekening akan disesuaikan.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.TRANSFERS.DELETE(row.id));
          toast.success('Transfer internal berhasil dihapus');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'transfer_date',
      header: 'Tanggal & No. Transfer',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-800">{formatDate(row.transfer_date)}</p>
          <p className="text-xs font-mono text-slate-500">{row.transfer_no}</p>
        </div>
      ),
    },
    { key: 'branch_name', header: 'Cabang', render: (row) => <span className="font-medium text-slate-800">{row.branch_name}</span> },
    {
      key: 'direction',
      header: 'Perpindahan Saldo',
      render: (row) => (
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-1 rounded bg-rose-50 text-rose-700 font-medium">
            {row.from_account_type === 'sparepart' ? 'Kas Sparepart' : 'Kas Laba & Jasa'}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-medium">
            {row.to_account_type === 'sparepart' ? 'Kas Sparepart' : 'Kas Laba & Jasa'}
          </span>
        </div>
      ),
    },
    { key: 'amount', header: 'Nominal', render: (row) => <span className="font-bold text-slate-900">{formatRupiah(row.amount)}</span> },
    {
      key: 'status',
      header: 'Status & Catatan',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} />
          {row.notes && <p className="text-xs text-slate-500 mt-1">{row.notes}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex items-center gap-1">
          {row.proof_file && (
            <a href={getUploadUrl(row.proof_file)} target="_blank" rel="noreferrer" className="p-1.5 text-slate-500 hover:text-brand-600 rounded-lg">
              <FileText className="w-4 h-4" />
            </a>
          )}
          {row.status === 'active' && ['owner', 'kepala_bengkel'].includes(user?.role) && (
            <button type="button" onClick={() => handleVoid(row)} className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg" title="Void Transfer">
              <Ban className="w-4 h-4" />
            </button>
          )}
          {['owner', 'kepala_bengkel', 'admin_kasir'].includes(user?.role) && (
            <button type="button" onClick={() => handleDelete(row)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Hapus Transfer">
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
          <h1 className="text-2xl font-bold text-slate-900">Transfer Internal Antar Rekening</h1>
          <p className="text-sm text-slate-500">
            Pemindahan saldo antar Kas Sparepart dan Kas Laba & Jasa dalam cabang yang sama (bukan pendapatan baru).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormBranch(user?.branch_id ? { value: user.branch_id, label: `${user.branch_code} - ${user.branch_name}` } : null);
            setFromType('sparepart');
            setToType('laba_jasa');
            setTransferDate(new Date());
            setAmount('');
            setNotes('');
            setProofFile(null);
            setModalOpen(true);
          }}
          className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Transfer Internal</span>
        </button>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        searchPlaceholder="Cari no. transfer, catatan..."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Catat Transfer Internal">
        <form onSubmit={handleSubmit} className="space-y-4">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="Dari Rekening"
              required
              options={ACCOUNT_TYPE_OPTIONS}
              value={fromType}
              onChange={(opt) => {
                setFromType(opt.value);
                setToType(opt.value === 'sparepart' ? 'laba_jasa' : 'sparepart');
              }}
            />
            <SelectField
              label="Ke Rekening"
              required
              options={ACCOUNT_TYPE_OPTIONS}
              value={toType}
              onChange={(opt) => {
                setToType(opt.value);
                setFromType(opt.value === 'sparepart' ? 'laba_jasa' : 'sparepart');
              }}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePickerField label="Tanggal Transfer" required selected={transferDate} onChange={setTransferDate} />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nominal (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Contoh: 500000"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Catatan</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alasan pemindahan saldo..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bukti (Opsional)</label>
            <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setProofFile(e.target.files?.[0] || null)} className="w-full text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl">
              {saving ? 'Menyimpan...' : 'Simpan Transfer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
