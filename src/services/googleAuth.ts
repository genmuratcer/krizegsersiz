import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Keep access token strictly in memory — never persist to localStorage or sessionStorage.
let isSigningIn = false;
let cachedAccessToken: string | null = null;

function createDriveProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  // Force Google consent screen so the user can check the Google Drive permission box.
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  });
  return provider;
}

async function verifyDriveScopeGranted(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    if (!res.ok) return true; // If tokeninfo is unreachable, let the Drive API call validate
    const info = (await res.json()) as { scope?: string };
    const granted = (info.scope || '').split(/\s+/);
    return granted.includes('https://www.googleapis.com/auth/drive');
  } catch {
    return true;
  }
}

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthRequired?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthRequired?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthRequired?.(null);
    }
  });
};

export const signInWithGoogleDrive = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const provider = createDriveProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive erişim anahtarı alınamadı. Lütfen tekrar deneyin.');
    }

    const hasDriveScope = await verifyDriveScopeGranted(credential.accessToken);
    if (!hasDriveScope) {
      cachedAccessToken = null;
      throw new Error(
        'Google izin penceresinde Google Drive erişim kutucuğu işaretlenmedi. Lütfen tekrar "Google Drive ile Bağlan" butonuna tıklayıp açılan ekranda Google Drive izin kutusunu işaretleyerek onaylayın.'
      );
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google oturum açma penceresi kapatıldı.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Tarayıcı açılır pencereyi engelledi. Lütfen izin verip tekrar deneyin.');
    }
    throw err instanceof Error ? err : new Error('Google ile oturum açılamadı.');
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => cachedAccessToken;

export const clearDriveAccessToken = (): void => {
  cachedAccessToken = null;
};

export const signOutGoogleDrive = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
