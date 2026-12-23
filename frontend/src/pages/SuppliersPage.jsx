import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestPost, requestPut, requestDelete, getErrorMessage } from '@/utils/request';
import DataTable from '@/components/DataTable';
import Modal from '@/components/Modal';
import { confirmToast } from '@/components/ConfirmToast';

export default function SuppliersPage() {
  const { user } = useAuth();
  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.SUPPLIERS.LIST);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', phone: '', address: '', bank_name: '', bank_account: '', is_active: true });

  const openModal = (row = null) => {
    setEditing(row);
    setForm(
      row
        ? {
            code: row.code,
            name: row.name,
            phone: row.phone || '',
            address: row.address || '',
            bank_name: row.bank_name || '',
            bank_account: row.bank_account || '',
            is_active: Boolean(row.is_active),
          }
        : { code: '', name: '', phone: '', address: '', bank_name: '', bank_account: '', is_active: true }
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      toast.error('Kode dan nama supplier wajib diisi');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.SUPPLIERS.UPDATE(editing.id), form);
        toast.success('Supplier berhasil diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.SUPPLIERS.CREATE, form);
        toast.success('Supplier berhasil ditambahkan');
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Nonaktifkan Supplier?',
      message: `Supplier ${row.name} akan dinonaktifkan.`,
      confirmText: 'Ya, Nonaktifkan',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.SUPPLIERS.DELETE(row.id));
          toast.success('Supplier dinonaktifkan');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    { key: 'code', header: 'Kode', render: (r) => <span className="font-mono text-xs font-bold">{r.code}</span> },
    { key: 'name', header: 'Nama Supplier', render: (r) => <span className="font-semibold text-slate-800">{r.name}</span> },
    { key: 'phone', header: 'Telepon', render: (r) => r.phone || '-' },
    { key: 'bank', header: 'Rekening Bank', render: (r) => (r.bank_name ? `${r.bank_name} - ${r.bank_account}` : '-') },
    {
      key: 'is_active',
      header: 'Status',
      render: (r) => (
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${r.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
          {r.is_active ? 'Aktif' : 'Nonaktif'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (r) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => openModal(r)} className="p-1.5 text-slate-500 hover:text-brand-600 rounded-lg">
            <Edit2 className="w-4 h-4" />
          </button>
          {user?.role === 'owner' && r.is_active === 1 && (
            <button type="button" onClick={() => handleDelete(r)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg">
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
          <h1 className="text-2xl font-bold text-slate-900">Master Data Supplier</h1>
          <p className="text-sm text-slate-500">Daftar pemasok sparepart untuk instruksi pembayaran K01.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Supplier</span>
        </button>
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
        searchPlaceholder="Cari kode, nama supplier, bank..."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Supplier' : 'Tambah Supplier'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Kode Supplier *</label>
              <input type="text" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="SUP-005" className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Supplier *</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="PT Contoh Parts" className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Telepon</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Bank</label>
              <input type="text" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} placeholder="BCA / Mandiri / BRI" className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">No. Rekening</label>
            <input type="text" value={form.bank_account} onChange={(e) => setForm({ ...form, bank_account: e.target.value })} className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Alamat</label>
            <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full p-3 text-sm border border-slate-300 rounded-lg" />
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
