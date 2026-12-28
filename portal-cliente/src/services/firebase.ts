import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, initializeFirestore } from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

export const isFirebaseEmulatorMode = import.meta.env.MODE === 'emulator';

const productionConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId:     import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const emulatorConfig = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-calc-local.firebaseapp.com',
  projectId: 'demo-calc-local',
  storageBucket: 'demo-calc-local.appspot.com',
  messagingSenderId: '000000000000',
  appId: '1:000000000000:web:portal-local',
};

// O modo emulator usa configuração totalmente fictícia e não depende de arquivos .env.
const firebaseConfig = isFirebaseEmulatorMode ? emulatorConfig : productionConfig;

export const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = isFirebaseEmulatorMode
  ? initializeFirestore(app, { experimentalForceLongPolling: true })
  : getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, 'us-central1');

if (isFirebaseEmulatorMode) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}
