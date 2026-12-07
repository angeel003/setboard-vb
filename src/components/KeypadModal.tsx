import { useEffect, useState } from 'react';
import { Check, Delete, Trash2, X } from 'lucide-react';

interface KeypadModalProps {
  open: boolean;
  title: string;
  initialNumber: number | null;
  usedNumbers?: number[];
  isCaptain?: boolean;
  allowCaptainToggle?: boolean;
  onConfirm: (number: number | null, makeCaptain?: boolean) => void;
  onClose: () => void;
}

export function KeypadModal({
  open,
  title,
  initialNumber,
  usedNumbers = [],
  isCaptain = false,
  allowCaptainToggle = true,
  onConfirm,
  onClose,
}: KeypadModalProps) {
  const [digits, setDigits] = useState('');
  const [captain, setCaptain] = useState(isCaptain);

  useEffect(() => {
    if (open) {
      setDigits(initialNumber ? String(initialNumber) : '');
      setCaptain(isCaptain);
    }
  }, [open, initialNumber, isCaptain]);

  if (!open) return null;

  const parsed = digits ? Number(digits) : null;
  const isDuplicate = parsed !== null && usedNumbers.includes(parsed);
  const isValid =
    parsed === null || (parsed >= 1 && parsed <= 99 && !isDuplicate);

  const pressDigit = (d: string) => {
    setDigits((prev) => {
      if (prev.length >= 2) return prev;
      if (prev === '' && d === '0') return '';
      return prev + d;
    });
  };

  const handleSave = () => {
    if (!isValid) return;
    onConfirm(parsed, captain);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-t-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:rounded-2xl safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">{title}</h3>
            <p className="text-xs text-zinc-500">Dorsal del jugador (1–99)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`mb-2 flex items-center justify-between rounded-xl border px-4 py-2.5 ${
            isDuplicate
              ? 'border-rose-400 bg-rose-50'
              : 'border-zinc-200 bg-zinc-50'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Dorsal
          </span>
          <span
            className={`text-3xl font-extrabold tabular-nums tracking-tight ${
              isDuplicate ? 'text-rose-700' : 'text-zinc-900'
            }`}
          >
            {digits || '—'}
          </span>
        </div>

        {isDuplicate && (
          <p className="mb-2.5 border-l-4 border-rose-600 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800">
            El dorsal #{parsed} ya está asignado en esta alineación.
          </p>
        )}

        {allowCaptainToggle && (
          <button
            type="button"
            onClick={() => setCaptain((c) => !c)}
            className={`mb-3 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              captain
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <span className="inline-flex flex-col items-center leading-none font-extrabold">
              <span className="text-[11px]">C</span>
              <span
                className={`mt-0.5 h-[2px] w-3 ${
                  captain ? 'bg-amber-400' : 'bg-zinc-400'
                }`}
              />
            </span>
            <span>{captain ? 'Capitán en pista (activo)' : 'Marcar como Capitán en pista'}</span>
          </button>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressDigit(d)}
              className="h-12 rounded-xl border border-zinc-200 bg-white text-xl font-bold tabular-nums text-zinc-900 transition hover:bg-zinc-50 active:scale-95"
            >
              {d}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              onConfirm(null, false);
              onClose();
            }}
            className="flex h-12 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 active:scale-95"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Vaciar</span>
          </button>

          <button
            type="button"
            onClick={() => pressDigit('0')}
            className="h-12 rounded-xl border border-zinc-200 bg-white text-xl font-bold tabular-nums text-zinc-900 transition hover:bg-zinc-50 active:scale-95"
          >
            0
          </button>

          <button
            type="button"
            onClick={() => setDigits((prev) => prev.slice(0, -1))}
            aria-label="Borrar dígito"
            className="flex h-12 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 text-zinc-700 active:scale-95"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          disabled={!isValid}
          onClick={handleSave}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 text-sm font-bold text-white transition hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          <span>Confirmar</span>
        </button>
      </div>
    </div>
  );
}
