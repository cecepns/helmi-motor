import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestPost, requestPut, requestDelete, getErrorMessage } from '@/utils/request';
import { formatRupiah } from '@/utils/formatters';
import DataTable from '@/components/DataTable';
import Modal from '@/components/Modal';
import { confirmToast } from '@/components/ConfirmToast';

export default function BranchesPage() {
  const { user } = useAuth();
  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.BRANCHES.LIST);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', address: '', phone: '', is_active: true });

  const openModal = (row = null) => {
    setEditing(row);
    setForm(
      row
        ? {
            code: row.code,
            name: row.name,
            address: row.address || '',
            phone: row.phone || '',
            is_active: Boolean(row.is_active),
          }
        : { code: '', name: '', address: '', phone: '', is_active: true }
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      toast.error('Kode dan nama cabang wajib diisi');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await requestPut(API_ENDPOINTS.BRANCHES.UPDATE(editing.id), form);
        toast.success('Data cabang berhasil diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.BRANCHES.CREATE, form);
        toast.success('Cabang baru & 2 rekening kas berhasil dibuat');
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
      title: 'Hapus Cabang?',
      message: `Cabang ${row.code} - ${row.name} beserta rekening kasnya akan dihapus permanen.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.BRANCHES.DELETE(row.id));
          toast.success('Cabang berhasil dihapus');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    { key: 'code', header: 'Kode', render: (r) => <span className="font-mono text-xs font-bold">{r.code}</span> },
    {
      key: 'name',
      header: 'Nama Cabang',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-800">{r.name}</p>
          {r.address && <p className="text-xs text-slate-500">{r.address}</p>}
        </div>
      ),
    },
    { key: 'phone', header: 'Telepon', render: (r) => r.phone || '-' },
    {
      key: 'sparepart_balance',
      header: 'Kas Sparepart',
      render: (r) => <span className="font-semibold text-blue-700">{formatRupiah(r.sparepart_balance)}</span>,
    },
    {
      key: 'laba_balance',
      header: 'Kas Laba',
      render: (r) => <span className="font-semibold text-amber-700">{formatRupiah(r.laba_balance)}</span>,
    },
    {
      key: 'jasa_balance',
      header: 'Kas Jasa',
      render: (r) => <span className="font-semibold text-indigo-700">{formatRupiah(r.jasa_balance)}</span>,
    },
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
      render: (r) =>
        user?.role === 'owner' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openModal(r)}
              className="px-2.5 py-1.5 text-xs font-medium text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-lg inline-flex items-center gap-1"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => handleDelete(r)}
              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
              title="Hapus Cabang"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Cabang Bengkel</h1>
          <p className="text-sm text-slate-500">
            Kelola data cabang. Setiap cabang baru otomatis memiliki 3 rekening terpisah: Kas Sparepart, Kas Laba, dan Kas Jasa.
          </p>
        </div>
        {user?.role === 'owner' && (
          <button
            type="button"
            onClick={() => openModal()}
            className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Cabang</span>
          </button>
        )}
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
        searchPlaceholder="Cari kode, nama cabang, alamat..."
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Cabang ${editing.name}` : 'Tambah Cabang Baru'}
        subtitle={!editing ? 'Otomatis membuat rekening Kas Sparepart, Kas Laba & Kas Jasa.' : undefined}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Kode Cabang *</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Contoh: BJN"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Cabang *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Banjaran"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Telepon</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0812-xxxx-xxxx"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Alamat</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Alamat lengkap cabang..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <span>Cabang Aktif</span>
            </label>
          )}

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
