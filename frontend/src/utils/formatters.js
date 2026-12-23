import { format, parseISO, isValid } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

export const formatRupiah = (amount) => {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
};

export const formatDate = (value, pattern = 'dd MMM yyyy') => {
  if (!value) return '-';
  const dateObj = typeof value === 'string' ? parseISO(value) : value;
  if (!isValid(dateObj)) return String(value);
  return format(dateObj, pattern, { locale: idLocale });
};

export const toApiDate = (dateObj) => {
  if (!dateObj) return '';
  if (typeof dateObj === 'string') return dateObj.slice(0, 10);
  if (!isValid(dateObj)) return '';
  return format(dateObj, 'yyyy-MM-dd');
};

export const ROLE_LABELS = {
  owner: 'Owner',
  kantor_pusat: 'Kantor Pusat',
  kepala_bengkel: 'Kepala Bengkel',
  admin_kasir: 'Admin / Kasir',
};

export const getRoleLabel = (role) => ROLE_LABELS[role] || role;

export const ACCOUNT_TYPE_LABELS = {
  sparepart: 'Kas Sparepart',
  laba: 'Kas Laba',
  jasa: 'Kas Jasa',
};

export const getAccountTypeLabel = (type) => ACCOUNT_TYPE_LABELS[type] || type;

export const ACCOUNT_TYPE_BADGES = {
  sparepart: 'bg-blue-50 text-blue-700',
  laba: 'bg-amber-50 text-amber-700',
  jasa: 'bg-indigo-50 text-indigo-700',
};

export const getUploadUrl = (filename) => {
  if (!filename) return null;
  const base = import.meta.env.VITE_UPLOADS_URL || 'https://api.kingcreativestudio.my.id/helmi-motor/uploads';
  return `${base}/${filename}`;
};
