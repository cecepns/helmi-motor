import { useMemo, useRef } from 'react';
import AsyncSelect from 'react-select/async';
import { requestGet } from '@/utils/request';

const customStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: '40px',
    borderRadius: '0.5rem',
    borderColor: state.isFocused ? '#0284c7' : '#cbd5e1',
    boxShadow: state.isFocused ? '0 0 0 2px rgba(2, 132, 199, 0.15)' : 'none',
    '&:hover': { borderColor: '#0284c7' },
    fontSize: '0.875rem',
    backgroundColor: state.isDisabled ? '#f1f5f9' : '#ffffff',
  }),
  menu: (base) => ({
    ...base,
    zIndex: 50,
    borderRadius: '0.5rem',
    fontSize: '0.875rem',
    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
  }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected
      ? '#0284c7'
      : state.isFocused
      ? '#e0f2fe'
      : 'transparent',
    color: state.isSelected ? '#ffffff' : '#1e293b',
    cursor: 'pointer',
  }),
};

export default function AsyncSelectField({
  label,
  endpoint,
  queryParams = {},
  mapOption,
  value,
  onChange,
  placeholder = 'Cari & pilih...',
  isClearable = true,
  isDisabled = false,
  required = false,
  error,
  prependOptions = [],
}) {
  const serializedParams = JSON.stringify(queryParams);
  const mapOptionRef = useRef(mapOption);
  const prependOptionsRef = useRef(prependOptions);
  mapOptionRef.current = mapOption;
  prependOptionsRef.current = prependOptions;

  const loadOptions = useMemo(() => {
    let timer;
    return (inputValue, callback) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const parsedParams = JSON.parse(serializedParams);
          const res = await requestGet(endpoint, {
            search: inputValue || '',
            limit: 25,
            page: 1,
            ...parsedParams,
          });
          const mapped = (res.data || []).map(mapOptionRef.current);
          const combined = inputValue ? mapped : [...prependOptionsRef.current, ...mapped];
          callback(combined);
        } catch {
          callback(prependOptionsRef.current);
        }
      }, 300);
    };
  }, [endpoint, serializedParams]);

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <AsyncSelect
        cacheOptions
        defaultOptions
        loadOptions={loadOptions}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        isClearable={isClearable}
        isDisabled={isDisabled}
        styles={customStyles}
        noOptionsMessage={({ inputValue }) =>
          inputValue ? `Tidak ada hasil untuk "${inputValue}"` : 'Ketik untuk mencari...'
        }
        loadingMessage={() => 'Memuat data...'}
      />
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
