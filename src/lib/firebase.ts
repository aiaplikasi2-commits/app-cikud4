import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseApp = initializeApp(firebaseConfig);

export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(firebaseApp);

export const ALLOWED_CLOUD_ADMIN_EMAIL = 'aiaplikasi2@gmail.com';

export function isAllowedCloudAdminUser(
  user: User | null | undefined
): user is User {
  if (!user || !user.emailVerified) return false;
  return (user.email || '').trim().toLowerCase() === ALLOWED_CLOUD_ADMIN_EMAIL;
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
  login_hint: ALLOWED_CLOUD_ADMIN_EMAIL,
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
  onAuthStateChanged(auth, (user) => {
    if (user && !isAllowedCloudAdminUser(user)) {
      void signOut(auth).catch(() => {});
    }
  });
}

async function probeBrowserReachability(
  url: string,
  mode: RequestMode = 'no-cors'
): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      mode,
      cache: 'no-store',
      signal: controller.signal,
    });
    if (mode === 'cors') {
      return res.ok;
    }
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

async function diagnoseFirebaseAuthNetworkError(): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Koneksi internet terputus (offline). Pastikan perangkat terhubung ke internet lalu coba kembali.';
  }

  const [identityOk, gapiOk, authIframeOk] = await Promise.all([
    probeBrowserReachability(
      `https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      'cors'
    ),
    probeBrowserReachability('https://apis.google.com/js/api.js', 'no-cors'),
    probeBrowserReachability(
      `https://${firebaseConfig.authDomain}/__/auth/iframe`,
      'no-cors'
    ),
  ]);

  const blockedTargets: string[] = [];
  if (!identityOk) blockedTargets.push('identitytoolkit.googleapis.com');
  if (!gapiOk) blockedTargets.push('apis.google.com');
  if (!authIframeOk) blockedTargets.push(firebaseConfig.authDomain);

  if (blockedTargets.length > 0) {
    return `Gagal menghubungi layanan Google/Firebase (${blockedTargets.join(', ')}) dari browser Anda (auth/network-request-failed). Penyebab umum: pemblokir iklan/tracker (AdGuard, uBlock, Brave Shields, Private DNS), VPN/firewall jaringan, atau koneksi lambat/terputus. Nonaktifkan pemblokir sementara atau buka di browser Chrome/Edge normal tanpa mode WebView.`;
  }

  return `Browser tidak dapat menyelesaikan handshake login Google dengan ${firebaseConfig.authDomain} (auth/network-request-failed). Ini biasanya terjadi jika browser/WebView memblokir cookie/iframe pihak ketiga, ekstensi privasi memutus iframe login Google, atau timeout jaringan (>15 detik). Izinkan cookie pihak ketiga untuk Google/Firebase atau buka aplikasi langsung di tab browser normal.`;
}

function getFirebaseErrorCode(err: unknown): string {
  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string'
  ) {
    return (err as { code: string }).code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1] : '';
}

export async function signInWithGoogleForCloudSync(): Promise<User> {
  try {
    if (auth.currentUser && !isAllowedCloudAdminUser(auth.currentUser)) {
      await signOut(auth).catch(() => {});
    }
    const result = await signInWithPopup(auth, googleProvider);
    const pickedEmail = result.user.email || 'tidak diketahui';
    if (!isAllowedCloudAdminUser(result.user)) {
      await signOut(auth).catch(() => {});
      throw new Error(
        `Akun Google "${pickedEmail}" tidak memiliki akses ke database cloud sekolah ini. Silakan pilih akun Google resmi: ${ALLOWED_CLOUD_ADMIN_EMAIL}.`
      );
    }
    return result.user;
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code === 'auth/network-request-failed') {
      const diagnosis = await diagnoseFirebaseAuthNetworkError();
      throw new Error(diagnosis);
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Popup login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Jendela login Google ditutup sebelum proses masuk selesai.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `Domain "${typeof window !== 'undefined' ? window.location.hostname : ''}" belum terdaftar pada Authorized Domains Firebase Authentication.`
      );
    }
    if (code === 'auth/web-storage-unsupported') {
      throw new Error(
        'Browser memblokir Web Storage / cookie pihak ketiga sehingga login Google tidak dapat dijalankan. Aktifkan cookie/storage di pengaturan browser.'
      );
    }
    throw err;
  }
}

export async function signOutFromCloudSync(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User as FirebaseUser };
