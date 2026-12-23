import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Edit2, Store } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestPut, getErrorMessage } from '@/utils/request';
import { formatRupiah } from '@/utils/formatters';
import DataTable from '@/components/DataTable';
import Modal from '@/components/Modal';
import AsyncSelectField from '@/components/AsyncSelectField';

export default function AccountsPage() {
  const { user, isGlobalRole } = useAuth();
  const [branchFilter, setBranchFilter] = useState(null);
  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, updateFilter, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.ACCOUNTS.LIST);

  const [editOpen, setEditOpen] = useState(false);
  const [selectedAcc, setSelectedAcc] = useState(null);
  const [initialBalance, setInitialBalance] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (initialBalance === '' || Number(initialBalance) < 0) {
      toast.error('Saldo awal harus >= 0');
      return;
    }
    setSaving(true);
    try {
      await requestPut(API_ENDPOINTS.ACCOUNTS.UPDATE_INITIAL_BALANCE(selectedAcc.id), {
        initial_balance: Number(initialBalance),
      });
      toast.success('Saldo awal berhasil diperbarui & saldo akhir dihitung ulang');
      setEditOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'branch_name', header: 'Cabang', render: (r) => <span className="font-semibold text-slate-800">{r.branch_code} - {r.branch_name}</span> },
    { key: 'name', header: 'Nama Rekening' },
    {
      key: 'account_type',
      header: 'Jenis Rekening',
      render: (r) => (
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${r.account_type === 'sparepart' ? 'bg-blue-50 text-blue-700' : 'bg-indigo-50 text-indigo-700'}`}>
          {r.account_type === 'sparepart' ? 'Kas Sparepart' : 'Kas Laba & Jasa'}
        </span>
      ),
    },
    { key: 'initial_balance', header: 'Saldo Awal', render: (r) => formatRupiah(r.initial_balance) },
    { key: 'current_balance', header: 'Saldo Akhir Saat Ini', render: (r) => <span className="font-bold text-slate-900">{formatRupiah(r.current_balance)}</span> },
    {
      key: 'actions',
      header: 'Aksi',
      render: (r) =>
        user?.role === 'owner' ? (
          <button
            type="button"
            onClick={() => {
              setSelectedAcc(r);
              setInitialBalance(String(r.initial_balance));
              setEditOpen(true);
            }}
            className="px-2.5 py-1.5 text-xs font-medium text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-lg inline-flex items-center gap-1"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Atur Saldo Awal</span>
          </button>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rekening & Saldo Awal Cabang</h1>
          <p className="text-sm text-slate-500">Pemisahan rekening Kas Sparepart dan Kas Laba & Jasa pada setiap cabang.</p>
        </div>
        {isGlobalRole && (
          <Link
            to="/branches"
            className="h-10 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-xs shrink-0"
          >
            <Store className="w-4 h-4 text-brand-600" />
            <span>Kelola Data Cabang</span>
          </Link>
        )}
      </div>

      {isGlobalRole && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 max-w-sm">
          <AsyncSelectField
            label="Filter Cabang"
            endpoint={API_ENDPOINTS.BRANCHES.LIST}
            mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
            value={branchFilter}
            onChange={(opt) => {
              setBranchFilter(opt);
              updateFilter('branch_id', opt?.value || '');
            }}
            placeholder="Semua Cabang"
          />
        </div>
      )}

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
        searchPlaceholder="Cari rekening atau cabang..."
      />

      <Modal isOpen={editOpen} onClose={() => setEditOpen(false)} title="Atur Saldo Awal Rekening" subtitle={selectedAcc?.name} size="sm">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Saldo Awal (Rp)</label>
            <input
              type="number"
              min="0"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl">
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
