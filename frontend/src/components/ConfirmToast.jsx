import toast from 'react-hot-toast';
import { AlertTriangle } from 'lucide-react';

export function confirmToast({
  title = 'Konfirmasi',
  message = 'Apakah Anda yakin ingin melanjutkan aksi ini?',
  confirmText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  variant = 'danger',
  onConfirm,
}) {
  toast.custom(
    (t) => (
      <div
        className={`${
          t.visible ? 'animate-enter' : 'animate-leave'
        } max-w-md w-full bg-white shadow-xl rounded-xl pointer-events-auto border border-slate-200 p-4`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`p-2 rounded-lg shrink-0 ${
              variant === 'danger' ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            <p className="text-xs text-slate-600 mt-1">{message}</p>
            <div className="flex items-center justify-end gap-2 mt-3">
              <button
                type="button"
                onClick={() => toast.dismiss(t.id)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                {cancelText}
              </button>
              <button
                type="button"
                onClick={async () => {
                  toast.dismiss(t.id);
                  if (onConfirm) await onConfirm();
                }}
                className={`px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors ${
                  variant === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-brand-600 hover:bg-brand-700'
                }`}
              >
                {confirmText}
              </button>
            </div>
          </div>
        </div>
      </div>
    ),
    { duration: 10000, position: 'top-center' }
  );
}
