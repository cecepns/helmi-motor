import { useState, useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import { startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '@/hooks/useAuth';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatRupiah, formatDate, toApiDate, getAccountTypeLabel } from '@/utils/formatters';
import { exportToExcel } from '@/utils/exportExcel';
import DataTable from '@/components/DataTable';
import AsyncSelectField from '@/components/AsyncSelectField';
import SelectField from '@/components/SelectField';
import DateRangePicker from '@/components/DateRangePicker';
import StatusBadge from '@/components/StatusBadge';

const REPORT_TABS = [
  { id: 'daily_in', label: 'Uang Masuk Harian' },
  { id: 'daily_out', label: 'Uang Keluar Harian' },
  { id: 'accounts', label: 'Saldo Rekening' },
  { id: 'branch_recap', label: 'Rekap Cabang' },
  { id: 'period_recap', label: 'Rekap Periode' },
  { id: 'closings', label: 'Laporan Closing' },
];

const PERIOD_OPTIONS = [
  { value: 'daily', label: 'Harian' },
  { value: 'weekly', label: 'Mingguan' },
  { value: 'monthly', label: 'Bulanan' },
  { value: 'yearly', label: 'Tahunan' },
];

export default function ReportsPage() {
  const { isGlobalRole } = useAuth();
  const [activeTab, setActiveTab] = useState('daily_in');
  const [branchFilter, setBranchFilter] = useState(null);
  const [dateRange, setDateRange] = useState([startOfMonth(new Date()), endOfMonth(new Date())]);

  const endpointMap = {
    daily_in: API_ENDPOINTS.REPORTS.DAILY_IN,
    daily_out: API_ENDPOINTS.REPORTS.DAILY_OUT,
    accounts: API_ENDPOINTS.ACCOUNTS.LIST,
    branch_recap: API_ENDPOINTS.REPORTS.BRANCH_RECAP,
    period_recap: API_ENDPOINTS.REPORTS.PERIOD_RECAP,
    closings: API_ENDPOINTS.CLOSINGS.LIST,
  };

  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, filters, updateFilter, loading, error, refetch } =
    usePaginatedData(endpointMap[activeTab], {
      start_date: toApiDate(dateRange[0]),
      end_date: toApiDate(dateRange[1]),
      period: 'daily',
    });

  const columns = useMemo(() => {
    switch (activeTab) {
      case 'daily_in':
        return [
          { key: 'trx_date', header: 'Tanggal', render: (r) => formatDate(r.trx_date) },
          { key: 'branch_name', header: 'Cabang' },
          { key: 'm01', header: 'M01 Kas Sparepart', render: (r) => formatRupiah(r.m01) },
          { key: 'm02', header: 'M02 Laba Sparepart', render: (r) => formatRupiah(r.m02) },
          { key: 'm03', header: 'M03 Jasa Ringan', render: (r) => formatRupiah(r.m03) },
          { key: 'm04', header: 'M04 Jasa KPB', render: (r) => formatRupiah(r.m04) },
          { key: 'm05', header: 'M05 Jasa Reguler', render: (r) => formatRupiah(r.m05) },
          { key: 'total_in', header: 'Total Masuk', render: (r) => <span className="font-bold text-emerald-600">{formatRupiah(r.total_in)}</span> },
        ];
      case 'daily_out':
        return [
          { key: 'trx_date', header: 'Tanggal', render: (r) => formatDate(r.trx_date) },
          { key: 'branch_name', header: 'Cabang' },
          { key: 'k01', header: 'K01 Bayar Sparepart', render: (r) => formatRupiah(r.k01) },
          { key: 'k02', header: 'K02 Operasional', render: (r) => formatRupiah(r.k02) },
          { key: 'total_out', header: 'Total Keluar', render: (r) => <span className="font-bold text-rose-600">{formatRupiah(r.total_out)}</span> },
        ];
      case 'accounts':
        return [
          { key: 'branch_name', header: 'Cabang' },
          { key: 'name', header: 'Nama Rekening' },
          {
            key: 'account_type',
            header: 'Jenis Rekening',
            render: (r) => getAccountTypeLabel(r.account_type),
          },
          { key: 'initial_balance', header: 'Saldo Awal', render: (r) => formatRupiah(r.initial_balance) },
          { key: 'current_balance', header: 'Saldo Akhir', render: (r) => <span className="font-bold text-slate-900">{formatRupiah(r.current_balance)}</span> },
        ];
      case 'branch_recap':
        return [
          { key: 'branch_name', header: 'Cabang', render: (r) => <span className="font-semibold">{r.branch_code} - {r.branch_name}</span> },
          { key: 'total_in', header: 'Penerimaan', render: (r) => <span className="text-emerald-600 font-semibold">{formatRupiah(r.total_in)}</span> },
          { key: 'total_out', header: 'Pengeluaran', render: (r) => <span className="text-rose-600 font-semibold">{formatRupiah(r.total_out)}</span> },
          { key: 'sparepart_balance', header: 'Kas Sparepart', render: (r) => <span className="text-blue-700 font-semibold">{formatRupiah(r.sparepart_balance)}</span> },
          { key: 'laba_balance', header: 'Kas Laba', render: (r) => <span className="text-amber-700 font-semibold">{formatRupiah(r.laba_balance)}</span> },
          { key: 'jasa_balance', header: 'Kas Jasa', render: (r) => <span className="text-indigo-700 font-semibold">{formatRupiah(r.jasa_balance)}</span> },
        ];
      case 'period_recap':
        return [
          { key: 'period_label', header: 'Periode', render: (r) => <span className="font-semibold">{r.period_label}</span> },
          { key: 'trx_count', header: 'Jumlah Trx' },
          { key: 'total_in', header: 'Total Masuk', render: (r) => <span className="text-emerald-600 font-semibold">{formatRupiah(r.total_in)}</span> },
          { key: 'total_out', header: 'Total Keluar', render: (r) => <span className="text-rose-600 font-semibold">{formatRupiah(r.total_out)}</span> },
          { key: 'net_cashflow', header: 'Selisih Bersih', render: (r) => <span className="font-bold">{formatRupiah(r.net_cashflow)}</span> },
        ];
      case 'closings':
        return [
          { key: 'closing_date', header: 'Tanggal Closing', render: (r) => formatDate(r.closing_date) },
          { key: 'branch_name', header: 'Cabang' },
          { key: 'submitted_by_name', header: 'Pengaju' },
          { key: 'reviewed_by_name', header: 'Pemeriksa', render: (r) => r.reviewed_by_name || '-' },
          { key: 'total_in', header: 'Masuk', render: (r) => formatRupiah(r.total_in) },
          { key: 'total_out', header: 'Keluar', render: (r) => formatRupiah(r.total_out) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ];
      default:
        return [];
    }
  }, [activeTab]);

  const handleExport = () => {
    exportToExcel(data, `laporan-${activeTab}-${toApiDate(new Date())}.xlsx`, activeTab);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Laporan Keuangan Bengkel</h1>
          <p className="text-sm text-slate-500">Filter rentang tanggal, cabang, ekspor Excel, dan cetak PDF.</p>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={data.length === 0}
            className="h-10 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3.5 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters (Date Range + Branch + Period) */}
      <div className="no-print bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {isGlobalRole && (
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
        )}
        <DateRangePicker
          label="Filter Rentang Tanggal"
          startDate={dateRange[0]}
          endDate={dateRange[1]}
          onChange={(update) => {
            setDateRange(update);
            updateFilter('start_date', toApiDate(update[0]));
            updateFilter('end_date', toApiDate(update[1] || update[0]));
          }}
        />
        {activeTab === 'period_recap' && (
          <SelectField
            label="Kelompok Periode"
            options={PERIOD_OPTIONS}
            value={filters.period || 'daily'}
            onChange={(opt) => updateFilter('period', opt?.value || 'daily')}
          />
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
        searchPlaceholder="Cari data laporan..."
      />
    </div>
  );
}
