import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCBuVHisbi_AK_pCy0FlO2sYNR1qEcwaZU',
  authDomain: 'project-d5abc9e6-b949-45f2-907.firebaseapp.com',
  projectId: 'project-d5abc9e6-b949-45f2-907',
  storageBucket: 'project-d5abc9e6-b949-45f2-907.firebasestorage.app',
  messagingSenderId: '978206074656',
  appId: '1:978206074656:web:ba4eb5aebb4dbe5f0d5945',
  measurementId: 'G-K2BZ6VSY3X',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
  });
} catch {
  firestoreInstance = getFirestore(app);
}
export const db = firestoreInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAP_ADMIN_EMAIL = 'babeltranavila@gmail.com';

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
  code?: string;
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
  const errObj = error as { code?: string; message?: string } | null;
  const origCode = typeof errObj?.code === 'string' ? errObj.code : undefined;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    code: origCode,
    operationType,
    path,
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
  };
  console.warn('Firestore notice:', errInfo);
  const wrapped = new Error(JSON.stringify(errInfo)) as Error & { code?: string };
  if (origCode) {
    wrapped.code = origCode;
  }
  throw wrapped;
}
