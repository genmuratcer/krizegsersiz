import { useState } from 'react';
import { Check, CloudUpload, Copy, Download, X } from 'lucide-react';
import { DRIVE_FOLDER_NAME } from '../services/googleDrive';
import type { ExerciseSession } from '../types/simulation';
import { buildCheckpointYaml, downloadStatusPacketMarkdown } from '../utils/checkpoint';
import { GoogleSignInButton } from './GoogleSignInButton';

interface CheckpointExportModalProps {
  session: ExerciseSession | null;
  open: boolean;
  heading?: string;
  driveConnected: boolean;
  driveAuthLoading: boolean;
  onSaveToDrive: (session: ExerciseSession) => void;
  onClose: () => void;
  onReturnToCenter?: () => void;
}

export function CheckpointExportModal({
  session,
  open,
  heading = 'Durum Paketi Kaydedildi',
  driveConnected,
  driveAuthLoading,
  onSaveToDrive,
  onClose,
  onReturnToCenter,
}: CheckpointExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open || !session) return null;

  const yamlText = buildCheckpointYaml(session);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(yamlText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored silently if blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">
              {session.exerciseId} · STATUS: {session.status} · Inject {session.currentInjectNumber} /{' '}
              {session.setup.targetInjectCount}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900">{heading}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="Kapat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-slate-50 p-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">
                Google Drive <span className="font-mono">{DRIVE_FOLDER_NAME}</span> ve Yerel Kayıt
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Durum paketi yerel hafızaya kaydedildi. Doğrudan Google Drive <span className="font-mono">{DRIVE_FOLDER_NAME}</span> klasörüne yükleyebilir veya <span className="font-mono">{session.exerciseId}.md</span> olarak indirebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {driveConnected ? (
                <button
                  type="button"
                  onClick={() => onSaveToDrive(session)}
                  className="inline-flex items-center gap-2 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <CloudUpload className="h-4 w-4" />
                  Drive&apos;a Kaydet
                </button>
              ) : (
                <GoogleSignInButton
                  onClick={() => onSaveToDrive(session)}
                  loading={driveAuthLoading}
                  label="Google Drive’a Kaydet"
                />
              )}
              <button
                type="button"
                onClick={() => downloadStatusPacketMarkdown(session)}
                className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                {session.exerciseId}.md İndir
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-xs font-medium text-slate-700">
                SIMULATION CHECKPOINT (YAML)
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-teal-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Kopyalandı' : 'YAML Kopyala'}
              </button>
            </div>
            <pre className="max-h-72 overflow-auto border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {yamlText}
            </pre>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            Oturumda Kal
          </button>
          {onReturnToCenter && (
            <button
              type="button"
              onClick={onReturnToCenter}
              className="bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
            >
              Egzersiz Merkezine Dön
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
