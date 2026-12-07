import { ArrowLeft, HardDrive, RefreshCw } from 'lucide-react';

interface TopBarProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  isOnline: boolean;
  pendingCount: number;
  cloudConfigured: boolean;
  onRetrySync?: () => void;
  onOpenInstallBackup: () => void;
}

export function TopBar({
  title,
  subtitle,
  onBack,
  isOnline,
  pendingCount,
  cloudConfigured,
  onRetrySync,
  onOpenInstallBackup,
}: TopBarProps) {
  const statusLabel = !isOnline
    ? 'Offline'
    : cloudConfigured
      ? 'En línea'
      : 'Local';

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 text-slate-900 backdrop-blur-xl safe-pt">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Volver"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#173F68] to-[#0D1B2A] text-white shadow-sm ring-1 ring-slate-900/10">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <circle cx="9" cy="8" r="1.2" fill="#E8995A" stroke="none" />
                <circle cx="15" cy="8" r="1.2" fill="#E8995A" stroke="none" />
                <circle cx="12" cy="16" r="1.2" fill="#E8995A" stroke="none" />
              </svg>
            </div>
          )}

          <div className="min-w-0">
            <h1 className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-[11px] font-medium text-slate-500">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {pendingCount > 0 && onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-800 active:scale-95"
              title="Reintentar envíos pendientes"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="tabular-nums">{pendingCount}</span>
            </button>
          )}

          <span
            title={
              isOnline
                ? 'Autoguardado local activo'
                : 'Sin cobertura · Todo se guarda en el dispositivo'
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 text-[11px] font-semibold text-slate-700"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                !isOnline
                  ? 'bg-amber-500'
                  : cloudConfigured
                    ? 'bg-emerald-500'
                    : 'bg-[#1E4F80]'
              }`}
            />
            <span>{statusLabel}</span>
          </span>

          <button
            type="button"
            onClick={onOpenInstallBackup}
            aria-label="Instalar app y copia de seguridad"
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-95"
          >
            <HardDrive className="h-3.5 w-3.5 text-slate-600" />
            <span className="hidden sm:inline">Copia</span>
          </button>
        </div>
      </div>
    </header>
  );
}
