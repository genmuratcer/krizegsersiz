import type { ExerciseSession } from '../types/simulation';
import { buildStatusPacketMarkdown, parseCheckpointInput } from '../utils/checkpoint';

export const DRIVE_FOLDER_NAME = 'KrizEgsersizleri';
export const TARGET_DRIVE_FOLDER_ID = '1PrM4X4gDZ0r5IYF9N89b-Heo055DaKYJ';
export const TARGET_DRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${TARGET_DRIVE_FOLDER_ID}`;

export interface DriveExerciseFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink?: string;
}

export interface DriveSavePlan {
  folderId: string;
  folderName: string;
  folderExists: boolean;
  existingFile: DriveExerciseFile | null;
  suggestedNewVersionName: string;
  defaultFileName: string;
}

export interface DriveSaveResult {
  file: DriveExerciseFile;
  folderId: string;
  action: 'CREATED' | 'UPDATED' | 'VERSIONED';
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(
  accessToken: string,
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new Error('AUTH_EXPIRED: Google Drive oturumunuzun süresi doldu. Lütfen yeniden bağlanın.');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (
      res.status === 403 &&
      (errText.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') ||
        errText.includes('insufficientPermissions') ||
        errText.includes('insufficient authentication scopes'))
    ) {
      throw new Error(
        'AUTH_EXPIRED: Google Drive erişim izni eksik (izin ekranındaki Google Drive kutucuğu işaretlenmemiş). Lütfen tekrar "Google Drive ile Bağlan"a tıklayıp açılan pencerede Google Drive kutucuğunu işaretleyerek onaylayın.'
      );
    }
    throw new Error(`Google Drive hatası (${res.status}): ${errText || res.statusText}`);
  }
  return res;
}

export async function resolveTargetFolder(
  accessToken: string
): Promise<{ id: string; name: string }> {
  const res = await driveFetch(
    accessToken,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      TARGET_DRIVE_FOLDER_ID
    )}?fields=id,name,mimeType,trashed&supportsAllDrives=true`
  );
  const folder = (await res.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    trashed?: boolean;
  };
  if (folder.trashed) {
    throw new Error('Hedef Google Drive klasörü çöp kutusuna taşınmış görünüyor.');
  }
  return {
    id: folder.id,
    name: folder.name || DRIVE_FOLDER_NAME,
  };
}

export async function listDriveExercises(
  accessToken: string,
  searchExerciseId?: string
): Promise<{ folderId: string; folderName: string; files: DriveExerciseFile[] }> {
  const folder = await resolveTargetFolder(accessToken);

  const nameFilter = searchExerciseId?.trim()
    ? ` and name contains '${escapeDriveQuery(searchExerciseId.trim())}'`
    : '';

  const q = `'${folder.id}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'${nameFilter}`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&orderBy=modifiedTime desc&pageSize=50&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,modifiedTime,webViewLink)`;

  const res = await driveFetch(accessToken, url);
  const data = (await res.json()) as { files?: DriveExerciseFile[] };
  return { folderId: folder.id, folderName: folder.name, files: data.files ?? [] };
}

/**
 * Inspects the target Drive folder (read-only) before asking explicit user confirmation.
 */
export async function prepareDriveSavePlan(
  accessToken: string,
  exerciseId: string
): Promise<DriveSavePlan> {
  const folder = await resolveTargetFolder(accessToken);
  const defaultFileName = `${exerciseId}.md`;

  const q = `'${folder.id}' in parents and trashed=false and name contains '${escapeDriveQuery(
    exerciseId
  )}'`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&orderBy=modifiedTime desc&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,modifiedTime,webViewLink)`;

  const res = await driveFetch(accessToken, url);
  const data = (await res.json()) as { files?: DriveExerciseFile[] };
  const matches = data.files ?? [];

  const exactMatch =
    matches.find((f) => f.name === defaultFileName || f.name === exerciseId) ??
    matches[0] ??
    null;

  let maxVersion = 1;
  for (const f of matches) {
    const m = f.name.match(/_v(\d+)/i);
    if (m?.[1]) {
      maxVersion = Math.max(maxVersion, Number(m[1]));
    }
  }

  return {
    folderId: folder.id,
    folderName: folder.name,
    folderExists: true,
    existingFile: exactMatch,
    suggestedNewVersionName: `${exerciseId}_v${maxVersion + 1}.md`,
    defaultFileName,
  };
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  markdownContent: string,
  boundary: string
): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/markdown; charset=UTF-8',
    '',
    markdownContent,
    `--${boundary}--`,
  ].join('\r\n');
}

/**
 * Executes the confirmed save/update directly inside TARGET_DRIVE_FOLDER_ID.
 * Must ONLY be called after explicit user confirmation in DriveSaveConfirmModal.
 */
export async function executeDriveSave(
  accessToken: string,
  session: ExerciseSession,
  plan: DriveSavePlan,
  strategy: 'CREATE_NEW' | 'UPDATE_EXISTING' | 'NEW_VERSION'
): Promise<DriveSaveResult> {
  const folderId = plan.folderId || TARGET_DRIVE_FOLDER_ID;
  const markdown = buildStatusPacketMarkdown(session);
  const boundary = `kriz_sim_boundary_${Date.now()}`;

  if (strategy === 'UPDATE_EXISTING' && plan.existingFile) {
    const isGoogleDoc = plan.existingFile.mimeType === 'application/vnd.google-apps.document';
    const metadata: Record<string, unknown> = {
      name: plan.existingFile.name,
      ...(isGoogleDoc ? { mimeType: 'application/vnd.google-apps.document' } : {}),
    };
    const body = buildMultipartBody(metadata, markdown, boundary);
    const res = await driveFetch(
      accessToken,
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        plan.existingFile.id
      )}?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,modifiedTime,webViewLink`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      }
    );
    const file = (await res.json()) as DriveExerciseFile;
    return { file, folderId, action: 'UPDATED' };
  }

  const targetName =
    strategy === 'NEW_VERSION' ? plan.suggestedNewVersionName : plan.defaultFileName;
  const metadata = {
    name: targetName,
    parents: [folderId],
    mimeType: 'text/markdown',
  };
  const body = buildMultipartBody(metadata, markdown, boundary);
  const res = await driveFetch(
    accessToken,
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
  const file = (await res.json()) as DriveExerciseFile;
  return {
    file,
    folderId,
    action: strategy === 'NEW_VERSION' ? 'VERSIONED' : 'CREATED',
  };
}

/**
 * Reads a saved exercise status packet from Google Drive (supports both `.md` files
 * and native Google Docs) and restores the full ExerciseSession.
 */
export async function loadExerciseFromDriveFile(
  accessToken: string,
  file: DriveExerciseFile
): Promise<ExerciseSession> {
  let content = '';

  if (file.mimeType === 'application/vnd.google-apps.document') {
    try {
      const res = await driveFetch(
        accessToken,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          file.id
        )}/export?mimeType=${encodeURIComponent('text/markdown')}`
      );
      content = await res.text();
    } catch {
      const res = await driveFetch(
        accessToken,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          file.id
        )}/export?mimeType=${encodeURIComponent('text/plain')}`
      );
      content = await res.text();
    }
  } else {
    const res = await driveFetch(
      accessToken,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        file.id
      )}?alt=media&supportsAllDrives=true`
    );
    content = await res.text();
  }

  return parseCheckpointInput(content);
}
