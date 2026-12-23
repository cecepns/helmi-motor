import DatePicker, { registerLocale } from 'react-datepicker';
import { id as idLocale } from 'date-fns/locale';
import { Calendar } from 'lucide-react';
import 'react-datepicker/dist/react-datepicker.css';

registerLocale('id', idLocale);

export default function DatePickerField({
  label,
  selected,
  onChange,
  placeholder = 'Pilih tanggal',
  isClearable = false,
  disabled = false,
  required = false,
  minDate,
  maxDate,
  error,
}) {
  const parsedDate = selected
    ? typeof selected === 'string'
      ? new Date(`${selected}T00:00:00`)
      : selected
    : null;

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <div className="relative">
        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <DatePicker
          locale="id"
          selected={parsedDate}
          onChange={onChange}
          dateFormat="dd MMM yyyy"
          placeholderText={placeholder}
          isClearable={isClearable}
          disabled={disabled}
          minDate={minDate}
          maxDate={maxDate}
          className="w-full h-10 pl-9 pr-8 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 disabled:bg-slate-100"
        />
      </div>
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
