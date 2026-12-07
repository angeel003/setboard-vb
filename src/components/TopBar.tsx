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
    <header className="no-print sticky top-0 z-30 border-b border-zinc-200/90 bg-white/90 text-zinc-900 backdrop-blur-md safe-pt">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Volver"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E4D7B] text-white shadow-2xs">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="8.5" x2="21" y2="8.5" strokeOpacity="0.6" />
                <line x1="3" y1="15.5" x2="21" y2="15.5" strokeOpacity="0.6" />
              </svg>
            </div>
          )}

          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold tracking-tight text-zinc-900 sm:text-base">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-[11px] font-medium text-zinc-500">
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
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 text-xs font-semibold text-amber-800 active:scale-95"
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
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[11px] font-semibold text-zinc-700"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                !isOnline
                  ? 'bg-amber-500'
                  : cloudConfigured
                    ? 'bg-emerald-500'
                    : 'bg-sky-600'
              }`}
            />
            <span>{statusLabel}</span>
          </span>

          <button
            type="button"
            onClick={onOpenInstallBackup}
            aria-label="Instalar app y copia de seguridad"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 active:scale-95"
          >
            <HardDrive className="h-3.5 w-3.5 text-zinc-600" />
            <span className="hidden sm:inline">Copia</span>
          </button>
        </div>
      </div>
    </header>
  );
}
