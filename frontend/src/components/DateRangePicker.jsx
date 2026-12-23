import DatePicker, { registerLocale } from 'react-datepicker';
import { id as idLocale } from 'date-fns/locale';
import { Calendar } from 'lucide-react';
import 'react-datepicker/dist/react-datepicker.css';

registerLocale('id', idLocale);

export default function DateRangePicker({
  label,
  startDate,
  endDate,
  onChange,
  placeholder = 'Pilih rentang tanggal',
  isClearable = true,
}) {
  const startObj = startDate ? (typeof startDate === 'string' ? new Date(`${startDate}T00:00:00`) : startDate) : null;
  const endObj = endDate ? (typeof endDate === 'string' ? new Date(`${endDate}T00:00:00`) : endDate) : null;

  return (
    <div className="w-full">
      {label && <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>}
      <div className="relative">
        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <DatePicker
          locale="id"
          selectsRange
          startDate={startObj}
          endDate={endObj}
          onChange={(update) => onChange(update)}
          dateFormat="dd MMM yyyy"
          placeholderText={placeholder}
          isClearable={isClearable}
          className="w-full h-10 pl-9 pr-8 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
        />
      </div>
    </div>
  );
}
