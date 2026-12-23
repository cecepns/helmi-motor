import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestPost, requestPut, requestDelete, getErrorMessage } from '@/utils/request';
import { getRoleLabel } from '@/utils/formatters';
import DataTable from '@/components/DataTable';
import Modal from '@/components/Modal';
import AsyncSelectField from '@/components/AsyncSelectField';
import SelectField from '@/components/SelectField';
import { confirmToast } from '@/components/ConfirmToast';

const ROLE_OPTIONS = [
  { value: 'owner', label: 'Owner' },
  { value: 'kantor_pusat', label: 'Kantor Pusat' },
  { value: 'kepala_bengkel', label: 'Kepala Bengkel' },
  { value: 'admin_kasir', label: 'Admin / Kasir' },
];

export default function UsersPage() {
  const { user } = useAuth();
  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.USERS.LIST);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', role: 'admin_kasir', is_active: true });
  const [formBranch, setFormBranch] = useState(null);

  const openModal = (row = null) => {
    setEditing(row);
    setForm(
      row
        ? { name: row.name, username: row.username, email: row.email || '', password: '', role: row.role, is_active: Boolean(row.is_active) }
        : { name: '', username: '', email: '', password: '', role: 'admin_kasir', is_active: true }
    );
    setFormBranch(row?.branch_id ? { value: row.branch_id, label: `${row.branch_code} - ${row.branch_name}` } : null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.username.trim() || (!editing && !form.password)) {
      toast.error('Nama, username, dan password wajib diisi');
      return;
    }
    if (['kepala_bengkel', 'admin_kasir'].includes(form.role) && !formBranch?.value) {
      toast.error('Cabang wajib dipilih untuk Kepala Bengkel / Admin Kasir');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, branch_id: formBranch?.value || null };
      if (editing) {
        await requestPut(API_ENDPOINTS.USERS.UPDATE(editing.id), payload);
        toast.success('Pengguna diperbarui');
      } else {
        await requestPost(API_ENDPOINTS.USERS.CREATE, payload);
        toast.success('Pengguna ditambahkan');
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
      title: 'Nonaktifkan Pengguna?',
      message: `Akun ${row.name} (${row.username}) akan dinonaktifkan.`,
      confirmText: 'Ya, Nonaktifkan',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.USERS.DELETE(row.id));
          toast.success('Pengguna dinonaktifkan');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'name',
      header: 'Nama & Username',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-800">{r.name}</p>
          <p className="text-xs text-slate-500">@{r.username}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Peran', render: (r) => <span className="font-medium text-slate-700">{getRoleLabel(r.role)}</span> },
    { key: 'branch_name', header: 'Cabang', render: (r) => r.branch_name || 'Semua Cabang (Pusat)' },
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
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => openModal(r)} className="p-1.5 text-slate-500 hover:text-brand-600 rounded-lg">
              <Edit2 className="w-4 h-4" />
            </button>
            {r.id !== user.id && r.is_active === 1 && (
              <button type="button" onClick={() => handleDelete(r)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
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
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Pengguna</h1>
          <p className="text-sm text-slate-500">Pengaturan akun Owner, Kantor Pusat, Kepala Bengkel, dan Admin/Kasir.</p>
        </div>
        {user?.role === 'owner' && (
          <button
            type="button"
            onClick={() => openModal()}
            className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pengguna</span>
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
        searchPlaceholder="Cari nama, username, cabang..."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Pengguna' : 'Tambah Pengguna'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Lengkap *</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Username *</label>
              <input type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="Peran"
              required
              options={ROLE_OPTIONS}
              value={form.role}
              onChange={(opt) => setForm({ ...form, role: opt.value })}
            />
            {['kepala_bengkel', 'admin_kasir'].includes(form.role) && (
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
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Password {editing ? '(Kosongkan jika tidak diubah)' : '*'}
            </label>
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg" />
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
