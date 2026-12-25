import { useState } from 'react';
import { CloudUpload, ExternalLink, Loader2, X } from 'lucide-react';
import {
  DRIVE_FOLDER_NAME,
  TARGET_DRIVE_FOLDER_URL,
  type DriveSavePlan,
  type DriveSaveResult,
} from '../services/googleDrive';
import type { ExerciseSession } from '../types/simulation';

interface DriveSaveConfirmModalProps {
  open: boolean;
  session: ExerciseSession | null;
  plan: DriveSavePlan | null;
  loadingPlan: boolean;
  saving: boolean;
  result: DriveSaveResult | null;
  error: string | null;
  onConfirm: (strategy: 'CREATE_NEW' | 'UPDATE_EXISTING' | 'NEW_VERSION') => void;
  onClose: () => void;
}

export function DriveSaveConfirmModal({
  open,
  session,
  plan,
  loadingPlan,
  saving,
  result,
  error,
  onConfirm,
  onClose,
}: DriveSaveConfirmModalProps) {
  const [selectedStrategy, setSelectedStrategy] = useState<'UPDATE_EXISTING' | 'NEW_VERSION'>(
    'UPDATE_EXISTING'
  );

  if (!open || !session) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-confirm-title"
    >
      <div className="w-full max-w-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">
              Google Drive · {DRIVE_FOLDER_NAME} · {session.exerciseId}
            </p>
            <h2 id="drive-confirm-title" className="mt-0.5 text-lg font-semibold text-slate-950">
              Google Drive Kayıt Onayı
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Kapat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {loadingPlan && (
            <div className="flex items-center gap-3 py-6 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
              <span>
                Google Drive üzerinde <span className="font-mono">{DRIVE_FOLDER_NAME}</span> klasörü ve mevcut kayıtlar kontrol ediliyor...
              </span>
            </div>
          )}

          {error && (
            <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-4 border border-teal-200 bg-teal-50/60 p-4">
              <div>
                <p className="text-sm font-semibold text-teal-950">
                  {result.action === 'UPDATED'
                    ? 'Mevcut Drive dosyası güncellendi.'
                    : result.action === 'VERSIONED'
                    ? 'Yeni sürüm Google Drive klasörüne kaydedildi.'
                    : 'Durum paketi Google Drive klasörüne kaydedildi.'}
                </p>
                <p className="mt-1 font-mono text-xs text-teal-900">
                  {DRIVE_FOLDER_NAME} / {result.file.name}
                </p>
              </div>
              {result.file.webViewLink && (
                <a
                  href={result.file.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-teal-800 bg-white px-3.5 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-50"
                >
                  Google Drive&apos;da Görüntüle
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          {!loadingPlan && plan && !result && (
            <>
              <div className="space-y-2 border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                <p>
                  <strong className="text-slate-900">Hedef Klasör:</strong>{' '}
                  <a
                    href={TARGET_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-slate-900 underline underline-offset-2 hover:text-teal-800"
                  >
                    {plan.folderName || DRIVE_FOLDER_NAME} ({plan.folderId})
                  </a>
                </p>
                <p>
                  <strong className="text-slate-900">Egzersiz Durumu:</strong>{' '}
                  <span className="font-mono">
                    {session.exerciseId} · STATUS: {session.status} · Inject{' '}
                    {session.currentInjectNumber}/{session.setup.targetInjectCount}
                  </span>
                </p>
                <p>
                  <strong className="text-slate-900">İçerik:</strong> Üst bilgiler, Kilitli 5 Hedef
                  tablosu, Karar Günlüğü, tam <span className="font-mono">SIMULATION CHECKPOINT</span>{' '}
                  YAML bloğu ve varsa ISO 22398 AAR raporu.
                </p>
              </div>

              {plan.existingFile ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-slate-900">
                    Aynı kodlu dosya zaten mevcut: <span className="font-mono text-xs">{plan.existingFile.name}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Google Drive dosyanızda değişiklik yapmadan önce aşağıdaki seçeneklerden birini onaylayın:
                  </p>

                  <label className="flex cursor-pointer items-start gap-3 border border-slate-200 p-3.5 hover:bg-slate-50">
                    <input
                      type="radio"
                      name="drive-save-strategy"
                      checked={selectedStrategy === 'UPDATE_EXISTING'}
                      onChange={() => setSelectedStrategy('UPDATE_EXISTING')}
                      className="mt-0.5"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-900">
                        Mevcut dosyayı güncelle ({plan.existingFile.name})
                      </p>
                      <p className="mt-0.5 text-slate-600">
                        Mevcut dosyanın içeriğini son durum paketiyle değiştirir.
                      </p>
                    </div>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 border border-slate-200 p-3.5 hover:bg-slate-50">
                    <input
                      type="radio"
                      name="drive-save-strategy"
                      checked={selectedStrategy === 'NEW_VERSION'}
                      onChange={() => setSelectedStrategy('NEW_VERSION')}
                      className="mt-0.5"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-slate-900">
                        Yeni sürüm olarak kaydet ({plan.suggestedNewVersionName})
                      </p>
                      <p className="mt-0.5 text-slate-600">
                        Önceki kayda dokunmadan klasöre yeni sürüm dosyası ekler.
                      </p>
                    </div>
                  </label>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-slate-700">
                  Google Drive hesabınızdaki <span className="font-mono text-xs">{DRIVE_FOLDER_NAME}</span>{' '}
                  klasörüne <span className="font-mono text-xs">{plan.defaultFileName}</span> dosyasını kaydetmeyi onaylıyor musunuz?
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {result ? 'Kapat' : 'Vazgeç'}
          </button>

          {!loadingPlan && plan && !result && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                onConfirm(plan.existingFile ? selectedStrategy : 'CREATE_NEW')
              }
              className="inline-flex items-center gap-2 bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5" />
              )}
              {saving ? 'Drive’a Kaydediliyor...' : 'Onayla ve Drive’a Kaydet'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
