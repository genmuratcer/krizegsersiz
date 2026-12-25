import React, { useRef, useState } from 'react';
import { CloudDownload, FileUp, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { DRIVE_FOLDER_NAME, type DriveExerciseFile } from '../services/googleDrive';
import type { ExerciseSession } from '../types/simulation';
import { parseCheckpointInput } from '../utils/checkpoint';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ResumeModalProps {
  open: boolean;
  onClose: () => void;
  onRestored: (session: ExerciseSession) => void;
  driveConnected: boolean;
  driveAuthLoading: boolean;
  driveFiles: DriveExerciseFile[];
  driveFilesLoading: boolean;
  loadingDriveFileId: string | null;
  driveError: string | null;
  onConnectDrive: () => void;
  onRefreshDriveFiles: (searchQuery?: string) => void;
  onResumeFromDriveFile: (file: DriveExerciseFile) => void;
}

export function ResumeModal({
  open,
  onClose,
  onRestored,
  driveConnected,
  driveAuthLoading,
  driveFiles,
  driveFilesLoading,
  loadingDriveFileId,
  driveError,
  onConnectDrive,
  onRefreshDriveFiles,
  onResumeFromDriveFile,
}: ResumeModalProps) {
  const [tab, setTab] = useState<'DRIVE' | 'LOCAL'>('DRIVE');
  const [searchId, setSearchId] = useState('');
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setFileName(file.name);
      setRawText(content);
    } catch {
      setError('Dosya okunamadı. Lütfen geçerli bir .md veya .yaml dosyası seçin.');
    }
  };

  const handleImport = () => {
    setError(null);
    try {
      const session = parseCheckpointInput(rawText);
      setRawText('');
      setFileName(null);
      onRestored(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Durum paketi ayrıştırılamadı.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-modal-title"
    >
      <div className="w-full max-w-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="resume-modal-title" className="text-lg font-semibold text-slate-900">
              Egzersize Devam Et (Resume)
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Google Drive <span className="font-mono text-xs">{DRIVE_FOLDER_NAME}</span> klasöründen{' '}
              <span className="font-mono text-xs">EXERCISE_ID</span> ile yükleyin veya yerel{' '}
              <span className="font-mono text-xs">.md / YAML</span> paketi içe aktarın.
            </p>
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

        {/* Source Switch Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setTab('DRIVE')}
            className={`py-2 text-xs font-semibold transition-colors ${
              tab === 'DRIVE' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Google Drive ({DRIVE_FOLDER_NAME})
          </button>
          <button
            type="button"
            onClick={() => setTab('LOCAL')}
            className={`py-2 text-xs font-semibold transition-colors ${
              tab === 'LOCAL' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Yerel .md Dosyası / YAML Yapıştır
          </button>
        </div>

        {tab === 'DRIVE' ? (
          <div className="space-y-4 p-6">
            {!driveConnected ? (
              <div className="border border-slate-200 bg-slate-50 p-6 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  Google Drive Hesabınıza Bağlanın
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
                  <span className="font-mono">{DRIVE_FOLDER_NAME}</span> klasöründeki{' '}
                  <span className="font-mono">KE-YYYYMMDD_HHMM</span> durum paketlerini arayıp tek tıkla kaldığınız turdan devam edebilirsiniz.
                </p>
                <div className="mt-5 flex justify-center">
                  <GoogleSignInButton
                    onClick={onConnectDrive}
                    loading={driveAuthLoading}
                    label="Google Drive ile Bağlan"
                  />
                </div>
              </div>
            ) : (
              <>
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRefreshDriveFiles(searchId);
                  }}
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchId}
                      onChange={(e) => setSearchId(e.target.value)}
                      placeholder="KE-YYYYMMDD_HHMM kodu girin veya boş bırakıp tümünü listeleyin"
                      className="w-full border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={driveFilesLoading}
                    className="bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    Ara
                  </button>
                  <button
                    type="button"
                    disabled={driveFilesLoading}
                    onClick={() => {
                      setSearchId('');
                      onRefreshDriveFiles('');
                    }}
                    className="border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
                    title="Yenile"
                  >
                    <RefreshCw className={`h-4 w-4 ${driveFilesLoading ? 'animate-spin' : ''}`} />
                  </button>
                </form>

                {driveError && (
                  <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
                    {driveError}
                  </div>
                )}

                {driveFilesLoading ? (
                  <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Drive kayıtları yükleniyor...</span>
                  </div>
                ) : driveFiles.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    <span className="font-mono">{DRIVE_FOLDER_NAME}</span> klasöründe eşleşen egzersiz kaydı bulunamadı.
                  </p>
                ) : (
                  <div className="max-h-72 divide-y divide-slate-200 overflow-y-auto border border-slate-200">
                    {driveFiles.map((file) => {
                      const isLoading = loadingDriveFileId === file.id;
                      return (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-mono font-semibold text-slate-900">
                              {file.name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {new Date(file.modifiedTime).toLocaleString('tr-TR')}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(loadingDriveFileId)}
                            onClick={() => onResumeFromDriveFile(file)}
                            className="inline-flex items-center gap-1.5 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {isLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CloudDownload className="h-3.5 w-3.5" />
                            )}
                            {isLoading ? 'Açılıyor...' : 'Devam Et'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-slate-300 bg-slate-50 px-4 py-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">
                  {fileName
                    ? `Yüklenen dosya: ${fileName}`
                    : 'Markdown (.md) veya YAML (.yaml) Durum Paketi Seçin'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Daha önce indirdiğiniz <span className="font-mono">KE-YYYYMMDD_HHMM.md</span> dosyasını seçebilirsiniz.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,.yaml,.yml,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <FileUp className="h-4 w-4" />
                Dosya Seç
              </button>
            </div>

            <div>
              <label htmlFor="checkpoint-paste" className="block text-sm font-medium text-slate-800">
                veya SIMULATION CHECKPOINT YAML / Markdown İçeriğini Yapıştırın
              </label>
              <textarea
                id="checkpoint-paste"
                rows={8}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`EXERCISE_ID: KE-20261210_1430\nSTATUS: PAUSED\n...`}
                className="mt-2 w-full border border-slate-300 bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {error && (
              <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                {error}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            Kapat
          </button>
          {tab === 'LOCAL' && (
            <button
              type="button"
              onClick={handleImport}
              disabled={!rawText.trim()}
              className="bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Kaldığı Yerden Devam Et
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
