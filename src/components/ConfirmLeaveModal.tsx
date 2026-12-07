import { AlertTriangle, ArrowLeft, X } from 'lucide-react';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

export interface LeaveWarningInfo {
  title: string;
  message: string;
}

interface ConfirmLeaveModalProps {
  open: boolean;
  warning: LeaveWarningInfo | null;
  onStay: () => void;
  onConfirmLeave: () => void;
}

export function ConfirmLeaveModal({
  open,
  warning,
  onStay,
  onConfirmLeave,
}: ConfirmLeaveModalProps) {
  useLockBodyScroll(open);

  if (!open || !warning) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-none touch-none bg-slate-950/60 p-3 backdrop-blur-[2px]"
      onClick={onStay}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl touch-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {warning.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onStay}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-600">{warning.message}</p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onStay}
            className="h-10 rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 active:scale-95"
          >
            Seguir aquí
          </button>
          <button
            type="button"
            onClick={onConfirmLeave}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 active:scale-95"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Salir igualmente</span>
          </button>
        </div>
      </div>
    </div>
  );
}
