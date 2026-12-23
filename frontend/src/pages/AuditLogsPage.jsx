import { useState } from 'react';
import { usePaginatedData } from '@/hooks/usePaginatedData';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, toApiDate } from '@/utils/formatters';
import DataTable from '@/components/DataTable';
import AsyncSelectField from '@/components/AsyncSelectField';
import DateRangePicker from '@/components/DateRangePicker';

export default function AuditLogsPage() {
  const [branchFilter, setBranchFilter] = useState(null);
  const [dateRange, setDateRange] = useState([null, null]);

  const { data, pagination, page, setPage, limit, setLimit, search, setSearch, updateFilter, loading, error, refetch } =
    usePaginatedData(API_ENDPOINTS.AUDIT_LOGS.LIST);

  const columns = [
    { key: 'created_at', header: 'Waktu', render: (r) => <span className="text-xs text-slate-600">{formatDate(r.created_at, 'dd MMM yyyy HH:mm')}</span> },
    { key: 'user_name', header: 'Pengguna', render: (r) => <span className="font-medium text-slate-800">{r.user_name || 'System'}</span> },
    { key: 'branch_name', header: 'Cabang', render: (r) => r.branch_name || 'Pusat' },
    { key: 'action', header: 'Aksi', render: (r) => <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{r.action}</span> },
    { key: 'description', header: 'Deskripsi Aktivitas', render: (r) => <span className="text-xs text-slate-700">{r.description}</span> },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Audit Log Aktivitas</h1>
        <p className="text-sm text-slate-500">Jejak pemeriksaan seluruh aktivitas penting pada sistem HMFS.</p>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        searchPlaceholder="Cari aksi, pengguna, deskripsi..."
      />
    </div>
  );
}
