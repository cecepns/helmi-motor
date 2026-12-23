import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, CreditCard, XCircle, FileText, Info, Trash2 } from 'lucide-react';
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

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'instructed', label: 'Instruksi Owner (Belum Bayar)' },
  { value: 'paid', label: 'Sudah Dibayar' },
  { value: 'cancelled', label: 'Dibatalkan' },
];

export default function SupplierPaymentsPage() {
  const { user, isGlobalRole } = useAuth();
  const [branchFilter, setBranchFilter] = useState(null);
  const [supplierFilter, setSupplierFilter] = useState(null);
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
  } = usePaginatedData(API_ENDPOINTS.SUPPLIER_PAYMENTS.LIST);

  // Create Instruction Modal (Owner only)
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formBranch, setFormBranch] = useState(null);
  const [formSupplier, setFormSupplier] = useState(null);
  const [formAmount, setFormAmount] = useState('');
  const [formInvoice, setFormInvoice] = useState('');
  const [formDate, setFormDate] = useState(new Date());
  const [formDueDate, setFormDueDate] = useState(null);
  const [formNotes, setFormNotes] = useState('');

  // Pay Modal (Kantor Pusat / Owner)
  const [payOpen, setPayOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [selectedSpi, setSelectedSpi] = useState(null);
  const [payDate, setPayDate] = useState(new Date());
  const [payNotes, setPayNotes] = useState('');
  const [payFile, setPayFile] = useState(null);

  const handleCreateInstruction = async (e) => {
    e.preventDefault();
    if (!formBranch?.value || !formSupplier?.value || !formAmount || Number(formAmount) <= 0 || !formDate) {
      toast.error('Cabang, supplier, tanggal instruksi, dan nominal (> 0) wajib diisi');
      return;
    }
    setCreating(true);
    try {
      await requestPost(API_ENDPOINTS.SUPPLIER_PAYMENTS.CREATE, {
        branch_id: formBranch.value,
        supplier_id: formSupplier.value,
        amount: Number(formAmount),
        invoice_no: formInvoice,
        instruction_date: toApiDate(formDate),
        due_date: toApiDate(formDueDate),
        notes: formNotes,
      });
      toast.success('Instruksi pembayaran berhasil dibuat untuk Kantor Pusat');
      setCreateOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    setPaying(true);
    try {
      const fd = new FormData();
      fd.append('payment_date', toApiDate(payDate));
      fd.append('payment_notes', payNotes);
      if (payFile) fd.append('payment_proof', payFile);

      await requestFormData(API_ENDPOINTS.SUPPLIER_PAYMENTS.PAY(selectedSpi.id), fd, 'post');
      toast.success('Pembayaran supplier berhasil & Kas Sparepart cabang diperbarui');
      setPayOpen(false);
      refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  const handleCancel = (row) => {
    confirmToast({
      title: 'Batalkan Instruksi Pembayaran?',
      message: `Instruksi ${row.instruction_no} ke ${row.supplier_name} akan dibatalkan.`,
      confirmText: 'Ya, Batalkan',
      onConfirm: async () => {
        try {
          await requestPost(API_ENDPOINTS.SUPPLIER_PAYMENTS.CANCEL(row.id));
          toast.success('Instruksi dibatalkan');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Instruksi Pembayaran?',
      message: `Instruksi ${row.instruction_no} (${formatRupiah(row.amount)}) akan dihapus permanen${
        row.status === 'paid' ? ' beserta transaksi K01 terkait dan saldo Kas Sparepart akan disesuaikan' : ''
      }.`,
      confirmText: 'Ya, Hapus',
      onConfirm: async () => {
        try {
          await requestDelete(API_ENDPOINTS.SUPPLIER_PAYMENTS.DELETE(row.id));
          toast.success('Instruksi pembayaran berhasil dihapus');
          refetch();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'instruction_no',
      header: 'No. Instruksi & Tgl',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-800">{row.instruction_no}</p>
          <p className="text-xs text-slate-500 mt-0.5">{formatDate(row.instruction_date)}</p>
        </div>
      ),
    },
    {
      key: 'branch_name',
      header: 'Cabang (Kas Sparepart)',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">{row.branch_name}</p>
          <p className="text-xs text-slate-500">Faktur: {row.invoice_no || '-'}</p>
        </div>
      ),
    },
    {
      key: 'supplier_name',
      header: 'Supplier',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">{row.supplier_name}</p>
          {row.bank_name && (
            <p className="text-xs text-slate-500">
              {row.bank_name} · {row.bank_account}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      render: (row) => <span className="font-bold text-slate-900 whitespace-nowrap">{formatRupiah(row.amount)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status} />
          <p className="text-[11px] text-slate-500 mt-1">
            {row.status === 'paid' ? `Dibayar oleh: ${row.paid_by_name}` : `Instruksi: ${row.instructed_by_name}`}
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {row.payment_proof && (
            <a
              href={getUploadUrl(row.payment_proof)}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 text-slate-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg"
              title="Lihat Bukti Bayar"
            >
              <FileText className="w-4 h-4" />
            </a>
          )}
          {row.status === 'instructed' && ['kantor_pusat', 'owner'].includes(user?.role) && (
            <button
              type="button"
              onClick={() => {
                setSelectedSpi(row);
                setPayDate(new Date());
                setPayNotes('');
                setPayFile(null);
                setPayOpen(true);
              }}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Bayar</span>
            </button>
          )}
          {row.status === 'instructed' && user?.role === 'owner' && (
            <button
              type="button"
              onClick={() => handleCancel(row)}
              className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg"
              title="Batalkan Instruksi"
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
          {user?.role === 'owner' && (
            <button
              type="button"
              onClick={() => handleDelete(row)}
              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
              title="Hapus Instruksi"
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
          <h1 className="text-2xl font-bold text-slate-900">Pembayaran Sparepart ke Supplier (K01)</h1>
          <p className="text-sm text-slate-500">
            Alur: Owner membuat instruksi pembayaran → Kantor Pusat mengeksekusi pembayaran dari Kas Sparepart cabang terkait.
          </p>
        </div>
        {['owner', 'kantor_pusat'].includes(user?.role) && (
          <button
            type="button"
            onClick={() => {
              setFormBranch(null);
              setFormSupplier(null);
              setFormAmount('');
              setFormInvoice('');
              setFormDate(new Date());
              setFormDueDate(null);
              setFormNotes('');
              setCreateOpen(true);
            }}
            className="h-10 px-4 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Instruksi / Pembelian</span>
          </button>
        )}
      </div>

      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <span>
          Sesuai kebijakan Helmi Hendra Motor, pembayaran pembelian sparepart ke supplier (<strong>K01</strong>) hanya dilakukan oleh{' '}
          <strong>Kantor Pusat</strong> berdasarkan <strong>instruksi Owner</strong>. Saat dibayar, sistem otomatis memotong saldo{' '}
          <strong>Kas Sparepart</strong> cabang yang dipilih.
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
        <AsyncSelectField
          label="Supplier"
          endpoint={API_ENDPOINTS.SUPPLIERS.LIST}
          mapOption={(s) => ({ value: s.id, label: `${s.code} - ${s.name}` })}
          value={supplierFilter}
          onChange={(opt) => {
            setSupplierFilter(opt);
            updateFilter('supplier_id', opt?.value || '');
          }}
          placeholder="Semua Supplier"
        />
        <SelectField
          label="Status"
          options={STATUS_OPTIONS}
          value={filters.status || ''}
          onChange={(opt) => updateFilter('status', opt?.value || '')}
        />
        <DateRangePicker
          label="Rentang Tanggal Instruksi"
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
        searchPlaceholder="Cari no. instruksi, faktur, supplier..."
      />

      {/* Modal Create Instruction (Owner) */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Instruksi Pembayaran Supplier"
        subtitle="Instruksi ini akan muncul di dashboard Kantor Pusat untuk dieksekusi."
      >
        <form onSubmit={handleCreateInstruction} className="space-y-4">
          <AsyncSelectField
            label="Sumber Kas Sparepart (Cabang / Kantor Pusat)"
            required
            endpoint={API_ENDPOINTS.BRANCHES.LIST}
            mapOption={(b) => ({
              value: b.id,
              label: b.is_head_office ? `${b.code} - ${b.name} (Wadah Pusat)` : `${b.code} - ${b.name}`,
            })}
            value={formBranch}
            onChange={setFormBranch}
            placeholder="Pilih Kantor Pusat atau cabang..."
          />
          <AsyncSelectField
            label="Supplier Tujuan"
            required
            endpoint={API_ENDPOINTS.SUPPLIERS.LIST}
            queryParams={{ is_active: 1 }}
            mapOption={(s) => ({ value: s.id, label: `${s.code} - ${s.name}` })}
            value={formSupplier}
            onChange={setFormSupplier}
            placeholder="Cari & pilih supplier..."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nominal (Rp) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="Contoh: 2500000"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">No. Faktur Supplier</label>
              <input
                type="text"
                value={formInvoice}
                onChange={(e) => setFormInvoice(e.target.value)}
                placeholder="Contoh: FKT-001"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DatePickerField label="Tanggal Instruksi" required selected={formDate} onChange={setFormDate} />
            <DatePickerField label="Jatuh Tempo (Opsional)" selected={formDueDate} onChange={setFormDueDate} isClearable />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Catatan Instruksi</label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Instruksi khusus untuk Kantor Pusat..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-60 rounded-xl"
            >
              {creating ? 'Menyimpan...' : 'Kirim Instruksi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Pay Instruction (Kantor Pusat) */}
      <Modal
        isOpen={payOpen}
        onClose={() => setPayOpen(false)}
        title="Eksekusi Pembayaran Supplier"
        subtitle={selectedSpi ? `${selectedSpi.instruction_no} · ${selectedSpi.supplier_name}` : ''}
      >
        {selectedSpi && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Cabang (Kas Sparepart):</span>
                <span className="font-semibold text-slate-800">{selectedSpi.branch_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nominal Pembayaran:</span>
                <span className="font-bold text-rose-600">{formatRupiah(selectedSpi.amount)}</span>
              </div>
              {selectedSpi.bank_name && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Rekening Supplier:</span>
                  <span className="font-medium text-slate-800">
                    {selectedSpi.bank_name} - {selectedSpi.bank_account}
                  </span>
                </div>
              )}
            </div>

            <DatePickerField label="Tanggal Pembayaran" required selected={payDate} onChange={setPayDate} />

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Catatan Pembayaran</label>
              <textarea
                rows={2}
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Contoh: Transfer via BCA Pusat..."
                className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Bukti Transfer (JPG/PNG/PDF)</label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                onChange={(e) => setPayFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={paying}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl"
              >
                {paying ? 'Memproses...' : 'Konfirmasi Sudah Dibayar'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
