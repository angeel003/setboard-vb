import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, FileUp, Keyboard, X } from 'lucide-react';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

interface QrScannerModalProps {
  open: boolean;
  title: string;
  placeholder?: string;
  allowFileImport?: boolean;
  onDetected: (rawText: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

export function QrScannerModal({
  open,
  title,
  placeholder = 'Pega aquí el código QR o código de partido...',
  allowFileImport = false,
  onDetected,
  onClose,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open) return;
    setFeedbackError(null);
    setCameraError(null);
    setManualText('');
    setMode('camera');
  }, [open]);

  useEffect(() => {
    if (!open || mode !== 'camera') return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const stopAll = () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Este navegador no permite abrir la cámara. Usa la pestaña "Escribir / Pegar".');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();

        const tick = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code?.data) {
                const res = onDetected(code.data);
                if (res.ok) {
                  stopAll();
                  onClose();
                  return;
                } else if (res.error) {
                  setFeedbackError(res.error);
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCameraError(
          'No se pudo acceder a la cámara (permiso denegado o sin cámara). Puedes pegar el código manualmente.'
        );
      }
    };

    startCamera();
    return stopAll;
  }, [open, mode, onDetected, onClose]);

  if (!open) return null;

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    const res = onDetected(manualText.trim());
    if (res.ok) {
      onClose();
    } else {
      setFeedbackError(res.error || 'Código no válido.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-none touch-none bg-slate-950/70 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('camera')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              mode === 'camera' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Camera className="h-4 w-4" />
            <span>Cámara QR</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              mode === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Keyboard className="h-4 w-4" />
            <span>Escribir / Pegar</span>
          </button>
        </div>

        {mode === 'camera' ? (
          <div>
            {cameraError ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-xs font-medium text-amber-900">
                <p>{cameraError}</p>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className="mt-3 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                >
                  Ir a entrada manual
                </button>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-2xl bg-slate-950">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="aspect-square w-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-48 w-48 rounded-3xl border-4 border-amber-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                </div>
                <p className="absolute right-0 bottom-2 left-0 text-center text-xs font-semibold text-white drop-shadow">
                  Apunta al código QR del dispositivo
                </p>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={submitManual} className="space-y-3">
            <textarea
              rows={3}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 p-3 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
            <div className={`grid gap-2 ${allowFileImport ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="submit"
                className="h-10 w-full rounded-xl bg-zinc-900 text-xs font-semibold text-white active:scale-[0.99]"
              >
                Cargar código
              </button>
              {allowFileImport && (
                <>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 active:scale-[0.99]"
                  >
                    <FileUp className="h-4 w-4" />
                    <span>Archivo .json</span>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const text = await file.text();
                      const res = onDetected(text);
                      e.target.value = '';
                      if (res.ok) {
                        onClose();
                      } else {
                        setFeedbackError(res.error || 'Archivo no válido.');
                      }
                    }}
                  />
                </>
              )}
            </div>
          </form>
        )}

        {feedbackError && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {feedbackError}
          </p>
        )}
      </div>
    </div>
  );
}
