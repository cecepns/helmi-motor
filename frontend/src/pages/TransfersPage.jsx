import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Ban, FileText, ArrowRight, Trash2, Landmark, Repeat } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestPost, requestDelete, requestFormData, getErrorMessage } from '@/utils/request';
import {
  formatRupiah,
  formatDate,
  toApiDate,
  getUploadUrl,
  getAccountTypeLabel,
  ACCOUNT_TYPE_BADGES,
} from '@/utils/formatters';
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
  { value: 'laba', label: 'Kas Laba' },
  { value: 'jasa', label: 'Kas Jasa' },
];

export default function TransfersPage() {
  const { user, isGlobalRole } = useAuth();
  const [activeTab, setActiveTab] = useState('head_office'); // 'head_office' | 'internal'

  // Setoran ke Kantor Pusat state
  const [hoBranchFilter, setHoBranchFilter] = useState(null);
  const [hoDateRange, setHoDateRange] = useState([null, null]);
  const hoTable = usePaginatedData(API_ENDPOINTS.HEAD_OFFICE_TRANSFERS.LIST);

  // Transfer Internal state
  const [intBranchFilter, setIntBranchFilter] = useState(null);
  const [intDateRange, setIntDateRange] = useState([null, null]);
  const intTable = usePaginatedData(API_ENDPOINTS.TRANSFERS.LIST);

  // Modal state (shared structure, adapts to activeTab)
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formBranch, setFormBranch] = useState(null);
  const [hoAccountType, setHoAccountType] = useState('sparepart');
  const [fromType, setFromType] = useState('sparepart');
  const [toType, setToType] = useState('laba');
  const [transferDate, setTransferDate] = useState(new Date());
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [proofFile, setProofFile] = useState(null);

  const openModal = () => {
    setFormBranch(user?.branch_id ? { value: user.branch_id, label: `${user.branch_code} - ${user.branch_name}` } : null);
    setHoAccountType('sparepart');
    setFromType('sparepart');
    setToType('laba');
    setTransferDate(new Date());
    setAmount('');
    setNotes('');
    setProofFile(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const branchId = isGlobalRole ? formBranch?.value : user?.branch_id;
    if (!branchId || !amount || Number(amount) <= 0 || !transferDate) {
      toast.error('Cabang, tanggal, dan nominal (> 0) wajib diisi');
      return;
    }

    if (activeTab === 'internal' && fromType === toType) {
      toast.error('Rekening asal dan tujuan harus berbeda');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('branch_id', branchId);
      fd.append('transfer_date', toApiDate(transferDate));
      fd.append('amount', amount);
      fd.append('notes', notes);
      if (proofFile) fd.append('proof_file', proofFile);

      if (activeTab === 'head_office') {
        fd.append('account_type', hoAccountType);
        await requestFormData(API_ENDPOINTS.HEAD_OFFICE_TRANSFERS.CREATE, fd, 'post');
        toast.success('Setoran kas ke Kantor Pusat berhasil dicatat');
        hoTable.refetch();
      } else {
        fd.append('from_account_type', fromType);
        fd.append('to_account_type', toType);
        await requestFormData(API_ENDPOINTS.TRANSFERS.CREATE, fd, 'post');
        toast.success('Transfer internal berhasil dicatat');
        intTable.refetch();
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = (row, isHeadOffice) => {
    confirmToast({
      title: isHeadOffice ? 'Batalkan Setoran ke Kantor Pusat?' : 'Batalkan Transfer Internal?',
      message: `${row.transfer_no} sebesar ${formatRupiah(row.amount)} akan di-void dan saldo rekening dikembalikan.`,
      confirmText: 'Ya, Void',
      onConfirm: async () => {
        try {
          if (isHeadOffice) {
            await requestPost(API_ENDPOINTS.HEAD_OFFICE_TRANSFERS.VOID(row.id));
            hoTable.refetch();
          } else {
            await requestPost(API_ENDPOINTS.TRANSFERS.VOID(row.id));
            intTable.refetch();
          }
          toast.success('Berhasil di-void');
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleDelete = (row, isHeadOffice) => {
    confirmToast({
      title: isHeadOffice ? 'Hapus Setoran ke Kantor Pusat?' : 'Hapus Transfer Internal?',
      message: `${row.transfer_no} sebesar ${formatRupiah(row.amount)} akan dihapus permanen dan saldo rekening akan disesuaikan.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          if (isHeadOffice) {
            await requestDelete(API_ENDPOINTS.HEAD_OFFICE_TRANSFERS.DELETE(row.id));
            hoTable.refetch();
          } else {
            await requestDelete(API_ENDPOINTS.TRANSFERS.DELETE(row.id));
            intTable.refetch();
          }
          toast.success('Data berhasil dihapus');
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const hoColumns = [
    {
      key: 'transfer_date',
      header: 'Tanggal & No. Setoran',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-800">{formatDate(row.transfer_date)}</p>
          <p className="text-xs font-mono text-slate-500">{row.transfer_no}</p>
        </div>
      ),
    },
    { key: 'branch_name', header: 'Cabang Pengirim', render: (row) => <span className="font-medium text-slate-800">{row.branch_name}</span> },
    {
      key: 'account_type',
      header: 'Kategori Kas → Pusat',
      render: (row) => (
        <div className="flex items-center gap-2 text-xs">
          <span className={`px-2.5 py-1 rounded-full font-semibold ${ACCOUNT_TYPE_BADGES[row.account_type] || ''}`}>
            {getAccountTypeLabel(row.account_type)}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-medium text-slate-700">Kantor Pusat</span>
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
          {row.status === 'active' && ['owner', 'kepala_bengkel', 'kantor_pusat'].includes(user?.role) && (
            <button type="button" onClick={() => handleVoid(row, true)} className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg" title="Void">
              <Ban className="w-4 h-4" />
            </button>
          )}
          {['owner', 'kepala_bengkel', 'kantor_pusat', 'admin_kasir'].includes(user?.role) && (
            <button type="button" onClick={() => handleDelete(row, true)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Hapus">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const intColumns = [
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
          <span className={`px-2 py-1 rounded font-medium ${ACCOUNT_TYPE_BADGES[row.from_account_type] || ''}`}>
            {getAccountTypeLabel(row.from_account_type)}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          <span className={`px-2 py-1 rounded font-medium ${ACCOUNT_TYPE_BADGES[row.to_account_type] || ''}`}>
            {getAccountTypeLabel(row.to_account_type)}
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
            <button type="button" onClick={() => handleVoid(row, false)} className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg" title="Void Transfer">
              <Ban className="w-4 h-4" />
            </button>
          )}
          {['owner', 'kepala_bengkel', 'admin_kasir'].includes(user?.role) && (
            <button type="button" onClick={() => handleDelete(row, false)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Hapus Transfer">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const currentTable = activeTab === 'head_office' ? hoTable : intTable;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pemindahan & Transfer Kas</h1>
          <p className="text-sm text-slate-500">
            Pemindahan harian kas cabang ke wadah Kantor Pusat maupun transfer antar rekening internal cabang.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{activeTab === 'head_office' ? 'Setor ke Kantor Pusat' : 'Transfer Internal'}</span>
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('head_office')}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            activeTab === 'head_office'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Landmark className="w-4 h-4" />
          <span>Setoran Cabang → Kantor Pusat</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('internal')}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            activeTab === 'internal'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Repeat className="w-4 h-4" />
          <span>Transfer Internal Rekening Cabang</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {isGlobalRole && (
          <AsyncSelectField
            label="Cabang"
            endpoint={API_ENDPOINTS.BRANCHES.LIST}
            queryParams={activeTab === 'head_office' ? { exclude_head_office: 1 } : {}}
            mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
            value={activeTab === 'head_office' ? hoBranchFilter : intBranchFilter}
            onChange={(opt) => {
              if (activeTab === 'head_office') {
                setHoBranchFilter(opt);
                hoTable.updateFilter('branch_id', opt?.value || '');
              } else {
                setIntBranchFilter(opt);
                intTable.updateFilter('branch_id', opt?.value || '');
              }
            }}
            placeholder="Semua Cabang"
          />
        )}
        {activeTab === 'head_office' && (
          <SelectField
            label="Kategori Kas"
            options={[{ value: '', label: 'Semua Kas' }, ...ACCOUNT_TYPE_OPTIONS]}
            value={hoTable.filters.account_type || ''}
            onChange={(opt) => hoTable.updateFilter('account_type', opt?.value || '')}
          />
        )}
        <DateRangePicker
          label="Rentang Tanggal"
          startDate={activeTab === 'head_office' ? hoDateRange[0] : intDateRange[0]}
          endDate={activeTab === 'head_office' ? hoDateRange[1] : intDateRange[1]}
          onChange={(update) => {
            if (activeTab === 'head_office') {
              setHoDateRange(update);
              hoTable.updateFilter('start_date', toApiDate(update[0]));
              hoTable.updateFilter('end_date', toApiDate(update[1] || update[0]));
            } else {
              setIntDateRange(update);
              intTable.updateFilter('start_date', toApiDate(update[0]));
              intTable.updateFilter('end_date', toApiDate(update[1] || update[0]));
            }
          }}
        />
      </div>

      <DataTable
        columns={activeTab === 'head_office' ? hoColumns : intColumns}
        data={currentTable.data}
        loading={currentTable.loading}
        error={currentTable.error}
        pagination={currentTable.pagination}
        search={currentTable.search}
        onSearchChange={currentTable.setSearch}
        onPageChange={currentTable.setPage}
        onLimitChange={currentTable.setLimit}
        onRetry={currentTable.refetch}
        searchPlaceholder="Cari no. dokumen, catatan, cabang..."
      />

      {/* Modal Create */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={activeTab === 'head_office' ? 'Catat Setoran ke Kantor Pusat' : 'Catat Transfer Internal Cabang'}
        subtitle={
          activeTab === 'head_office'
            ? 'Saldo cabang akan dipindahkan ke rekening Kantor Pusat sesuai kategori kas yang dipilih.'
            : 'Pemindahan saldo antar rekening dalam cabang yang sama.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {isGlobalRole && (
            <AsyncSelectField
              label={activeTab === 'head_office' ? 'Cabang Pengirim' : 'Cabang'}
              required
              endpoint={API_ENDPOINTS.BRANCHES.LIST}
              queryParams={activeTab === 'head_office' ? { exclude_head_office: 1 } : {}}
              mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
              value={formBranch}
              onChange={setFormBranch}
              placeholder="Pilih cabang..."
            />
          )}

          {activeTab === 'head_office' ? (
            <SelectField
              label="Kategori Kas yang Dipindahkan ke Kantor Pusat"
              required
              options={ACCOUNT_TYPE_OPTIONS}
              value={hoAccountType}
              onChange={(opt) => setHoAccountType(opt.value)}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField
                label="Dari Rekening"
                required
                options={ACCOUNT_TYPE_OPTIONS}
                value={fromType}
                onChange={(opt) => setFromType(opt.value)}
              />
              <SelectField
                label="Ke Rekening"
                required
                options={ACCOUNT_TYPE_OPTIONS.filter((o) => o.value !== fromType)}
                value={toType}
                onChange={(opt) => setToType(opt.value)}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePickerField label="Tanggal" required selected={transferDate} onChange={setTransferDate} />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nominal (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Contoh: 1500000"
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
              placeholder="Contoh: Setoran harian ke rekening Kantor Pusat..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bukti Transfer (Opsional)</label>
            <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setProofFile(e.target.files?.[0] || null)} className="w-full text-xs" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
