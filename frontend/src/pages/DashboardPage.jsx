import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Store,
  Truck,
  ClipboardCheck,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Landmark,
  Layers,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestGet, getErrorMessage } from '@/utils/request';
import { formatRupiah, toApiDate, getAccountTypeLabel, ACCOUNT_TYPE_BADGES } from '@/utils/formatters';
import AsyncSelectField from '@/components/AsyncSelectField';
import DateRangePicker from '@/components/DateRangePicker';
import toast from 'react-hot-toast';

export default function DashboardPage() {
  const { user, isGlobalRole } = useAuth();
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [dateRange, setDateRange] = useState([new Date(), new Date()]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const [startDate, endDate] = dateRange;

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await requestGet(API_ENDPOINTS.DASHBOARD.SUMMARY, {
        branch_id: selectedBranch?.value || '',
        start_date: toApiDate(startDate),
        end_date: toApiDate(endDate || startDate),
      });
      setSummary(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat ringkasan dashboard'));
    } finally {
      setLoading(false);
    }
  }, [selectedBranch, startDate, endDate]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const totals = summary?.totals || {};
  const headOffice = summary?.headOffice || {};
  const branches = summary?.branches || [];
  const categories = summary?.categories || [];
  const alerts = summary?.alerts || {};

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Keuangan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isGlobalRole
              ? 'Pemantauan terpusat & terpisah untuk seluruh cabang Helmi Hendra Motor'
              : `Ringkasan saldo & arus kas Cabang ${user?.branch_name}`}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
          {isGlobalRole && (
            <div className="w-full sm:w-56">
              <AsyncSelectField
                label="Filter Cabang"
                endpoint={API_ENDPOINTS.BRANCHES.LIST}
                queryParams={{ exclude_head_office: 1 }}
                mapOption={(b) => ({ value: b.id, label: `${b.code} - ${b.name}` })}
                value={selectedBranch}
                onChange={setSelectedBranch}
                placeholder="Semua Cabang"
              />
            </div>
          )}
          <div className="w-full sm:w-64">
            <DateRangePicker
              label="Rentang Tanggal"
              startDate={startDate}
              endDate={endDate}
              onChange={(update) => setDateRange(update)}
              isClearable={false}
            />
          </div>
          <button
            type="button"
            onClick={fetchSummary}
            className="h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg text-sm font-medium text-slate-700 inline-flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Actionable Alerts */}
      {(alerts.pending_instructions > 0 || alerts.pending_closings > 0 || alerts.pending_voids > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {alerts.pending_instructions > 0 && (
            <Link
              to="/supplier-payments"
              className="flex items-center justify-between p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100/70 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Truck className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">{alerts.pending_instructions} Instruksi Bayar Supplier</p>
                  <p className="text-xs text-amber-700">Menunggu pembayaran Kantor Pusat</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-amber-600" />
            </Link>
          )}
          {alerts.pending_closings > 0 && (
            <Link
              to="/closings"
              className="flex items-center justify-between p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 hover:bg-sky-100/70 transition-colors"
            >
              <div className="flex items-center gap-3">
                <ClipboardCheck className="w-5 h-5 text-sky-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">{alerts.pending_closings} Closing Menunggu Review</p>
                  <p className="text-xs text-sky-700">Perlu persetujuan Kepala Bengkel</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-sky-600" />
            </Link>
          )}
          {alerts.pending_voids > 0 && (
            <Link
              to="/transactions"
              className="flex items-center justify-between p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 hover:bg-rose-100/70 transition-colors"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">{alerts.pending_voids} Pengajuan Void Transaksi</p>
                  <p className="text-xs text-rose-700">Menunggu persetujuan koreksi</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-rose-600" />
            </Link>
          )}
        </div>
      )}

      {/* Top Consolidated 3 Rekening + Arus Kas Periode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Kas Sparepart</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg xl:text-xl font-bold text-blue-900 mt-3 tabular-nums whitespace-nowrap">
            {loading ? '...' : formatRupiah(totals.sparepart_balance)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Saldo cabang (M01 - K01)</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Kas Laba</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg xl:text-xl font-bold text-amber-900 mt-3 tabular-nums whitespace-nowrap">
            {loading ? '...' : formatRupiah(totals.laba_balance)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Saldo cabang (M02 Laba Sparepart)</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Kas Jasa</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg xl:text-xl font-bold text-indigo-900 mt-3 tabular-nums whitespace-nowrap">
            {loading ? '...' : formatRupiah(totals.jasa_balance)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Saldo cabang (M03-M05 - K02)</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Uang Masuk</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg xl:text-xl font-bold text-emerald-600 mt-3 tabular-nums whitespace-nowrap">
            {loading ? '...' : formatRupiah(totals.period_in)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Total M01 - M05 periode ini</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Uang Keluar</span>
            <div className="p-2 rounded-xl bg-rose-50 text-rose-600 shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-lg xl:text-xl font-bold text-rose-600 mt-3 tabular-nums whitespace-nowrap">
            {loading ? '...' : formatRupiah(totals.period_out)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Total K01 & K02 periode ini</p>
        </div>
      </div>

      {/* Wadah Kas Kantor Pusat (Global Roles) */}
      {isGlobalRole && (
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-2xl p-5 text-white shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-700/80">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-brand-600/20 text-brand-400 border border-brand-500/30">
                <Landmark className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold">Wadah Kas Kantor Pusat</h2>
                <p className="text-xs text-slate-400">
                  Hasil pengumpulan setoran harian dari cabang & sumber pembelian sparepart ke supplier luar
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/transfers"
                className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold transition-colors"
              >
                Setoran Cabang → Pusat
              </Link>
              <Link
                to="/supplier-payments"
                className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-xs font-semibold transition-colors"
              >
                Bayar Supplier Luar
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-4">
            <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
              <p className="text-xs text-blue-300">Kas Sparepart (Pusat)</p>
              <p className="text-lg font-bold mt-1">{loading ? '...' : formatRupiah(headOffice.sparepart_balance)}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
              <p className="text-xs text-amber-300">Kas Laba (Pusat)</p>
              <p className="text-lg font-bold mt-1">{loading ? '...' : formatRupiah(headOffice.laba_balance)}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700">
              <p className="text-xs text-indigo-300">Kas Jasa (Pusat)</p>
              <p className="text-lg font-bold mt-1">{loading ? '...' : formatRupiah(headOffice.jasa_balance)}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-brand-900/40 border border-brand-500/30">
              <p className="text-xs text-brand-300">Total Wadah Pusat</p>
              <p className="text-lg font-bold mt-1">{loading ? '...' : formatRupiah(headOffice.total_balance)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Semua Kategori Terpisah */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-3">
          <Layers className="w-5 h-5 text-brand-600" />
          <span>Rincian Per Kategori Transaksi (Periode Dipilih)</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {categories.map((cat) => (
            <div key={cat.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{cat.code}</span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${ACCOUNT_TYPE_BADGES[cat.account_type] || ''}`}>
                  {getAccountTypeLabel(cat.account_type)}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-800 mt-2">{cat.name}</p>
              <p className={`text-lg font-bold mt-1 ${cat.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}`}>
                {cat.type === 'in' ? '+' : '-'} {formatRupiah(cat.total_amount)}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">{cat.trx_count} transaksi</p>
            </div>
          ))}
        </div>
      </div>

      {/* Per-Branch Separated Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Store className="w-5 h-5 text-brand-600" />
            <span>Rincian Saldo & Arus Kas per Cabang</span>
          </h2>
          <span className="text-xs text-slate-500">{branches.length} Cabang Ditampilkan</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {branches.map((b) => (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 hover:border-brand-300 transition-colors">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{b.code}</span>
                  <h3 className="text-base font-bold text-slate-900 mt-1">Cabang {b.name}</h3>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-400">Total Saldo</span>
                  <p className="text-sm font-bold text-slate-900">{formatRupiah(b.total_balance)}</p>
                </div>
              </div>

              <div className="space-y-2 my-4">
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50/70 border border-blue-100">
                  <span className="text-xs font-medium text-blue-700">Kas Sparepart</span>
                  <span className="text-sm font-bold text-blue-950 tabular-nums whitespace-nowrap">
                    {formatRupiah(b.sparepart_balance)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-100">
                  <span className="text-xs font-medium text-amber-700">Kas Laba</span>
                  <span className="text-sm font-bold text-amber-950 tabular-nums whitespace-nowrap">
                    {formatRupiah(b.laba_balance)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-100">
                  <span className="text-xs font-medium text-indigo-700">Kas Jasa</span>
                  <span className="text-sm font-bold text-indigo-950 tabular-nums whitespace-nowrap">
                    {formatRupiah(b.jasa_balance)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span>M01 Kas Sparepart</span>
                  <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">{formatRupiah(b.m01)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span>M02 Laba Sparepart</span>
                  <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">{formatRupiah(b.m02)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span>Jasa (M03 - M05)</span>
                  <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                    {formatRupiah(b.m03 + b.m04 + b.m05)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-600 pt-1 border-t border-slate-100">
                  <span>Masuk / Keluar</span>
                  <span className="tabular-nums whitespace-nowrap">
                    <strong className="text-emerald-600">+{formatRupiah(b.period_in)}</strong>
                    <span className="text-slate-300 mx-1">/</span>
                    <strong className="text-rose-600">-{formatRupiah(b.period_out)}</strong>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
