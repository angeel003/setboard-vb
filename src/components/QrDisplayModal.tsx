import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Eye, FileDown, Link2, QrCode, Share2, X } from 'lucide-react';
import type { GameMode, Player, SetNumber, TeamSide } from '../types/volleyball';
import { CourtBoard } from './CourtBoard';
import { formatTimeShort } from '../lib/volleyball';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

interface QrDisplayModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  payload: string;
  shareUrl?: string;
  onDownloadFile?: () => void;
  // Optional lineup details for the "Hoja Digital" high-contrast fallback tab
  lineupPreview?: {
    mode: GameMode;
    setNumber: SetNumber;
    side: TeamSide;
    matchCode: string;
    teamName?: string;
    teamColor?: string;
    positions: Record<number, number | null>;
    liberos: [number | null, number | null];
    captainNumber: number | null;
    players?: Player[];
  };
  onClose: () => void;
}

export function QrDisplayModal({
  open,
  title,
  subtitle,
  payload,
  shareUrl,
  onDownloadFile,
  lineupPreview,
  onClose,
}: QrDisplayModalProps) {
  const [qrSvgUrl, setQrSvgUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [tab, setTab] = useState<'qr' | 'sheet'>('qr');

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open || !payload) return;
    setTab('qr');
    QRCode.toDataURL(payload, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrSvgUrl)
      .catch(() => setQrSvgUrl(''));
  }, [open, payload]);

  if (!open) return null;

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const nativeShareUrl = async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: subtitle,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy if user cancelled or unsupported
      }
    }
    await copyShareUrl();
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
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {lineupPreview && (
          <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('qr')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                tab === 'qr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <QrCode className="h-4 w-4" />
              <span>QR Offline</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('sheet')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                tab === 'sheet' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Eye className="h-4 w-4" />
              <span>Hoja Digital</span>
            </button>
          </div>
        )}

        {tab === 'qr' ? (
          <div className="flex flex-col items-center">
            <div className="rounded-3xl border-2 border-slate-200 bg-white p-3 shadow-inner">
              {qrSvgUrl ? (
                <img
                  src={qrSvgUrl}
                  alt="Código QR"
                  className="h-64 w-64 object-contain sm:h-72 sm:w-72"
                />
              ) : (
                <div className="flex h-64 w-64 items-center justify-center text-sm text-slate-400">
                  Generando QR...
                </div>
              )}
            </div>

            <div className="mt-3 w-full rounded-2xl bg-slate-50 p-2.5 text-center">
              <p className="text-[11px] font-medium text-slate-500">
                QR ultra-compacto ({payload.length} caracteres) · Funciona en modo avión
              </p>
              <div className="mt-1.5 flex items-center justify-center gap-2">
                <code className="max-w-[240px] truncate rounded-lg bg-white px-2 py-1 text-xs font-mono font-bold text-slate-800 ring-1 ring-slate-200">
                  {payload}
                </code>
                <button
                  type="button"
                  onClick={copyPayload}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white active:scale-95"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
            </div>

            {shareUrl && (
              <div className={`mt-2.5 grid w-full gap-2 ${onDownloadFile ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="flex h-10 items-center justify-center gap-1 rounded-xl border border-zinc-300 bg-white px-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 active:scale-95"
                >
                  {copiedUrl ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5 text-zinc-600" />
                  )}
                  <span>{copiedUrl ? 'Copiado' : 'Enlace'}</span>
                </button>
                <button
                  type="button"
                  onClick={nativeShareUrl}
                  className="flex h-10 items-center justify-center gap-1 rounded-xl bg-zinc-900 px-2 text-xs font-semibold text-white active:scale-95"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Compartir</span>
                </button>
                {onDownloadFile && (
                  <button
                    type="button"
                    onClick={onDownloadFile}
                    className="flex h-10 items-center justify-center gap-1 rounded-xl border border-zinc-300 bg-white px-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 active:scale-95"
                  >
                    <FileDown className="h-3.5 w-3.5 text-zinc-600" />
                    <span>Archivo</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          lineupPreview && (
            <div>
              <div className="mb-2 flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2 text-white">
                <span className="text-xs font-bold">
                  Partido #{lineupPreview.matchCode} · Set {lineupPreview.setNumber}
                </span>
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                  {lineupPreview.side === 'A' ? 'LOCAL' : 'VISITANTE'}
                </span>
              </div>
              <CourtBoard
                mode={lineupPreview.mode}
                positions={lineupPreview.positions}
                liberos={lineupPreview.liberos}
                captainNumber={lineupPreview.captainNumber}
                players={lineupPreview.players}
                teamColor={lineupPreview.teamColor || '#dc2626'}
                teamLabel={lineupPreview.teamName || (lineupPreview.side === 'A' ? 'Local' : 'Visitante')}
                readOnly
              />
              <p className="mt-2 text-center text-[11px] text-slate-500">
                Muestra esta pantalla al árbitro si no hubiera cámara disponible · {formatTimeShort(Date.now())}
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
}
