import { useState } from 'react';
import {
  ArrowRight,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DRIVE_FOLDER_NAME,
  TARGET_DRIVE_FOLDER_URL,
  type DriveExerciseFile,
} from '../services/googleDrive';
import type { ExerciseSession, ExerciseStatus } from '../types/simulation';
import { downloadStatusPacketMarkdown } from '../utils/checkpoint';
import { GoogleAccountBar, GoogleSignInButton } from './GoogleSignInButton';

interface ExerciseCenterProps {
  sessions: ExerciseSession[];
  onStartNew: () => void;
  onResumeSession: (session: ExerciseSession) => void;
  onOpenImportModal: () => void;
  onDeleteSession: (exerciseId: string) => void;
  // Google Drive props
  driveConnected: boolean;
  driveUserEmail: string | null;
  driveUserName: string | null;
  driveAuthLoading: boolean;
  driveAuthError: string | null;
  driveFiles: DriveExerciseFile[];
  driveFilesLoading: boolean;
  driveFolderExists: boolean;
  loadingDriveFileId: string | null;
  onConnectDrive: () => void;
  onDisconnectDrive: () => void;
  onRefreshDriveFiles: (searchQuery?: string) => void;
  onResumeFromDriveFile: (file: DriveExerciseFile) => void;
  onSaveLocalToDrive: (session: ExerciseSession) => void;
}

const STATUS_DISPLAY: Record<ExerciseStatus, { text: string; className: string }> = {
  ACTIVE: { text: 'ACTIVE', className: 'text-teal-800 font-semibold' },
  PAUSED: { text: 'PAUSED', className: 'text-amber-800 font-semibold' },
  TERMINATED: { text: 'TERMINATED', className: 'text-rose-900 font-semibold' },
  COMPLETED: { text: 'COMPLETED', className: 'text-slate-900 font-semibold' },
};

export function ExerciseCenter({
  sessions,
  onStartNew,
  onResumeSession,
  onOpenImportModal,
  onDeleteSession,
  driveConnected,
  driveUserEmail,
  driveUserName,
  driveAuthLoading,
  driveAuthError,
  driveFiles,
  driveFilesLoading,
  driveFolderExists,
  loadingDriveFileId,
  onConnectDrive,
  onDisconnectDrive,
  onRefreshDriveFiles,
  onResumeFromDriveFile,
  onSaveLocalToDrive,
}: ExerciseCenterProps) {
  const [driveSearch, setDriveSearch] = useState('');

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      {/* Executive Header Block */}
      <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-8 lg:flex-row lg:items-end">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-slate-500">
            ISO 22398 · ISO 22361 · FEMA HSEEP Metodolojisi
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Kriz Egzersizi Yöneticisi
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Yönetim Kurulu ve C-seviye kriz komiteleri için adaptif, sıra tabanlı simülasyon ve kapalı döngü öğrenme platformu. Kilitli 5 hedef üzerinden kanıt odaklı değerlendirme, yetki kapısı denetimi ve Google Drive <span className="font-mono text-sm">{DRIVE_FOLDER_NAME}</span> durum paketi yönetimi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Durum Paketi İçe Aktar (Resume)
          </button>
          <button
            type="button"
            onClick={onStartNew}
            className="inline-flex items-center gap-2 bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Yeni Egzersiz Başlat
          </button>
        </div>
      </div>

      {/* Methodological Charter Strip */}
      <div className="grid grid-cols-1 gap-6 border-b border-slate-200 py-7 md:grid-cols-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Tek Değerlendirme Paneli</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Sayısal <span className="font-mono text-xs">-10 / +10</span> ve <span className="font-mono text-xs">N/A</span> analizi yalnızca kurulumda kilitlenen 5 Egzersiz Hedefi için ve sadece Inject Kapanışında hesaplanır.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Bilinçli Ödünleşim ve Kanıt Ayrımı</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Negatif etki hata değil rasyonel <span className="italic">trade-off</span> göstergesidir; toplam başarı puanı hesaplanmaz, kanıt doygunluğu (<span className="font-mono text-xs">SUFFICIENT / PARTIAL / NOT_TESTED</span>) izlenir.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">9 Bileşenli Adaptif Motor</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Çift katmanlı epistemik <span className="font-mono text-xs">World State</span>, <span className="font-mono text-xs">Authority Guard</span> yetki kapısı, <span className="font-mono text-xs">Role Router</span> ve <span className="font-mono text-xs">Consistency Auditor</span> her turda birlikte çalışır.
          </p>
        </div>
      </div>

      {/* Google Drive KrizEgsersizleri Integration Panel */}
      <section
        className="mt-8 border border-slate-200 bg-white p-6"
        aria-labelledby="drive-sync-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="drive-sync-heading" className="text-base font-semibold text-slate-950">
                Google Drive — <span className="font-mono text-sm">{DRIVE_FOLDER_NAME}</span> Klasörü
              </h2>
              <a
                href={TARGET_DRIVE_FOLDER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 underline underline-offset-2 hover:text-slate-900"
              >
                Klasörü Aç
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Tüm durum paketleri doğrudan tanımlı Google Drive klasörünüze kaydedilir; mevcut{' '}
              <span className="font-mono">KE-YYYYMMDD_HHMM</span> kayıtlarını buradan arayıp kaldığınız turdan sürdürebilirsiniz.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {driveConnected ? (
              <GoogleAccountBar
                email={driveUserEmail}
                displayName={driveUserName}
                onSignOut={onDisconnectDrive}
              />
            ) : (
              <GoogleSignInButton
                onClick={onConnectDrive}
                loading={driveAuthLoading}
                label="Google Drive ile Bağlan"
              />
            )}
          </div>
        </div>

        {driveAuthError && (
          <div className="mt-4 border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
            {driveAuthError}
          </div>
        )}

        {driveConnected && (
          <div className="mt-5 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                className="flex flex-1 items-center gap-2 max-w-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  onRefreshDriveFiles(driveSearch);
                }}
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="EXERCISE_ID ile ara (örn. KE-20261210_1430)"
                    className="w-full border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={driveFilesLoading}
                  className="border border-slate-900 bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Ara
                </button>
              </form>

              <button
                type="button"
                disabled={driveFilesLoading}
                onClick={() => {
                  setDriveSearch('');
                  onRefreshDriveFiles('');
                }}
                className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${driveFilesLoading ? 'animate-spin' : ''}`} />
                Listeyi Yenile
              </button>
            </div>

            {driveFilesLoading ? (
              <div className="mt-4 flex items-center gap-2.5 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-slate-700" />
                <span>Google Drive {DRIVE_FOLDER_NAME} klasörü taranıyor...</span>
              </div>
            ) : !driveFolderExists ? (
              <p className="mt-4 py-4 text-xs text-slate-500">
                Google Drive hesabınızda henüz <span className="font-mono">{DRIVE_FOLDER_NAME}</span> klasörü bulunmuyor. İlk egzersizi Drive&apos;a kaydettiğinizde onayınızla otomatik oluşturulacaktır.
              </p>
            ) : driveFiles.length === 0 ? (
              <p className="mt-4 py-4 text-xs text-slate-500">
                <span className="font-mono">{DRIVE_FOLDER_NAME}</span> klasöründe eşleşen egzersiz kaydı bulunamadı.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <th className="px-4 py-2.5">Dosya Adı</th>
                      <th className="px-4 py-2.5">Biçim</th>
                      <th className="px-4 py-2.5">Son Değişiklik</th>
                      <th className="px-4 py-2.5 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {driveFiles.map((file) => {
                      const isLoadingThis = loadingDriveFileId === file.id;
                      const isGDoc =
                        file.mimeType === 'application/vnd.google-apps.document';
                      return (
                        <tr key={file.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono font-medium text-slate-900">
                            {file.name}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {isGDoc ? 'Google Dokümanı' : 'Markdown Durum Paketi'}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {new Date(file.modifiedTime).toLocaleString('tr-TR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={Boolean(loadingDriveFileId)}
                                onClick={() => onResumeFromDriveFile(file)}
                                className="inline-flex items-center gap-1.5 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                {isLoadingThis ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <CloudDownload className="h-3.5 w-3.5" />
                                )}
                                {isLoadingThis ? 'Yükleniyor...' : 'Drive’dan Devam Et'}
                              </button>
                              {file.webViewLink && (
                                <a
                                  href={file.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  title="Google Drive’da Aç"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Saved Exercises Registry (Local Storage) */}
      <section className="mt-8" aria-labelledby="saved-exercises-heading">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 id="saved-exercises-heading" className="text-lg font-semibold text-slate-900">
              Yerel Kayıtlı Egzersizler
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Tarayıcıda kayıtlı tüm tatbikatlar tekil <span className="font-mono text-xs">EXERCISE_ID</span> ile saklanır, yerel olarak devam ettirilebilir veya Google Drive&apos;a aktarılabilir.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            Toplam: {sessions.length}
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="mt-5 border border-slate-200 bg-white px-8 py-14 text-center">
            <p className="text-base font-semibold text-slate-900">
              Henüz yerel kayıtlı kriz egzersizi bulunmuyor
            </p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
              5 adımlı etkileşimli kurulum sihirbazı ile yeni bir C-seviye tatbikat başlatabilir, yukarıdan Google Drive <span className="font-mono text-xs">{DRIVE_FOLDER_NAME}</span> klasörüne bağlanabilir veya <span className="font-mono text-xs">.md</span> durum paketi içe aktarabilirsiniz.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStartNew}
                className="inline-flex items-center gap-2 bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800"
              >
                Yeni Egzersiz Başlat
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenImportModal}
                className="inline-flex items-center gap-2 border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
              >
                Durum Paketi İçe Aktar
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3.5">EXERCISE_ID</th>
                  <th className="px-5 py-3.5">Kurum ve Kriz Senaryosu</th>
                  <th className="px-5 py-3.5">Durum</th>
                  <th className="px-5 py-3.5">İlerleme</th>
                  <th className="px-5 py-3.5">Güncelleme</th>
                  <th className="px-5 py-3.5 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sessions.map((session) => {
                  const statusMeta = STATUS_DISPLAY[session.status];
                  const isFinished =
                    session.status === 'COMPLETED' || session.status === 'TERMINATED';
                  const updatedLabel = new Date(session.updatedAt).toLocaleString('tr-TR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <tr
                      key={session.exerciseId}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {session.exerciseId}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {session.setup.company.companyName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {session.setup.scenario.title} · {session.setup.pressureLevel} Baskı
                        </p>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs whitespace-nowrap">
                        <span className={statusMeta.className}>{statusMeta.text}</span>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        Inject {session.currentInjectNumber} / {session.setup.targetInjectCount}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                        {updatedLabel}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onResumeSession(session)}
                            className="inline-flex items-center gap-1.5 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
                          >
                            {isFinished ? (
                              <>
                                <FileText className="h-3.5 w-3.5" />
                                Raporu Görüntüle
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5" />
                                Devam Et
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveLocalToDrive(session)}
                            className="inline-flex items-center gap-1 border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                            title="Google Drive KrizEgsersizleri klasörüne kaydet"
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                            Drive
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadStatusPacketMarkdown(session)}
                            className="inline-flex items-center gap-1 border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                            title="Yerel .md durum paketini indir"
                          >
                            <Download className="h-3.5 w-3.5" />
                            .md
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSession(session.exerciseId)}
                            className="inline-flex items-center justify-center border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-800"
                            aria-label={`${session.exerciseId} yerel kaydını sil`}
                            title="Yerel Kaydı Sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
