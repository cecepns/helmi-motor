import Select from 'react-select';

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

export default function SelectField({
  label,
  options = [],
  value,
  onChange,
  placeholder = 'Pilih...',
  isClearable = false,
  isDisabled = false,
  isSearchable = true,
  required = false,
  error,
}) {
  const selectedOption =
    typeof value === 'object' && value !== null
      ? value
      : options.find((opt) => opt.value === value) || null;

  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <Select
        options={options}
        value={selectedOption}
        onChange={onChange}
        placeholder={placeholder}
        isClearable={isClearable}
        isDisabled={isDisabled}
        isSearchable={isSearchable}
        styles={customStyles}
        noOptionsMessage={() => 'Data tidak ditemukan'}
      />
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
