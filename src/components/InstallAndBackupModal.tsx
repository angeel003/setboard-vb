import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Share,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { exportAllData, importAllData } from '../lib/storage';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

interface InstallAndBackupModalProps {
  open: boolean;
  canInstallPrompt: boolean;
  isStandalone: boolean;
  isPersisted: boolean;
  onTriggerInstall: () => Promise<void>;
  onDataImported: () => Promise<void>;
  onClose: () => void;
}

export function InstallAndBackupModal({
  open,
  canInstallPrompt,
  isStandalone,
  isPersisted,
  onTriggerInstall,
  onDataImported,
  onClose,
}: InstallAndBackupModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useLockBodyScroll(open);

  if (!open) return null;

  const isIos =
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent);

  const handleExport = async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `setboard-copia-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Copia de seguridad descargada.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const counts = await importAllData(text);
      await onDataImported();
      setStatusMsg(
        `Restaurado: ${counts.teams} equipos, ${counts.templates} plantillas y ${counts.matches} partidos.`
      );
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Error al importar la copia.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-none touch-none bg-slate-950/55 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-zinc-900">
            App Offline y Copia de Seguridad
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Install section */}
        <div className="mb-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Smartphone className="h-4 w-4 text-[#1E4D7B]" />
            <span>Instalar en el móvil (sin tiendas)</span>
          </div>
          {isStandalone ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Ya está instalada como aplicación en este dispositivo.
            </p>
          ) : canInstallPrompt ? (
            <div className="mt-2.5">
              <p className="text-xs text-zinc-600">
                Añádela a tu pantalla de inicio para abrirla en modo avión sin depender del navegador.
              </p>
              <button
                type="button"
                onClick={onTriggerInstall}
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 py-2.5 text-xs font-semibold text-white active:scale-[0.99]"
              >
                <Download className="h-4 w-4" />
                <span>Instalar SetBoard ahora</span>
              </button>
            </div>
          ) : isIos ? (
            <div className="mt-2 space-y-1.5 text-xs text-zinc-700">
              <p className="font-medium">En iPhone / iPad (Safari) para conservar datos offline siempre:</p>
              <p className="flex items-center gap-1.5">
                1. Pulsa el icono <Share className="inline h-4 w-4 text-sky-600" /> <strong>Compartir</strong> abajo.
              </p>
              <p>
                2. Elige <strong>“Añadir a pantalla de inicio”</strong>.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-600">
              Abre el menú de tu navegador y pulsa <strong>“Instalar aplicación”</strong> o{' '}
              <strong>“Añadir a pantalla de inicio”</strong> para usarla como app nativa offline.
            </p>
          )}
        </div>

        {/* Local Storage Health */}
        <div className="mb-4 rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
              <HardDrive className="h-4 w-4 text-emerald-600" />
              <span>Memoria local protegida</span>
            </div>
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                isPersisted
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-zinc-100 text-zinc-700'
              }`}
            >
              {isPersisted ? 'Persistente' : 'IndexedDB activo'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">
            Cada toque se guarda al instante en el dispositivo. Exporta una copia si cambias de móvil.
          </p>
        </div>

        {/* Backup / Restore (Upload = Export OUT, Download = Import IN) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2.5 text-xs font-semibold text-white active:scale-95"
          >
            <Upload className="h-4 w-4" />
            <span>Exportar copia</span>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white py-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 active:scale-95"
          >
            <Download className="h-4 w-4" />
            <span>Importar copia</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>

        {statusMsg && (
          <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800">
            {statusMsg}
          </p>
        )}
      </div>
    </div>
  );
}
