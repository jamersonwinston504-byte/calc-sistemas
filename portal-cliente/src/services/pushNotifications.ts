import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { app, db } from './firebase';

const PREF_KEY = 'calc_portal_device_notifications_enabled_v1';
const TOKEN_KEY = 'calc_portal_fcm_token_v1';
const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();

export type DevicePermissionState = NotificationPermission | 'unsupported';

export interface DeviceNotificationStatus {
  supported: boolean;
  permission: DevicePermissionState;
  enabled: boolean;
  isIos: boolean;
  isStandalone: boolean;
  needsIosInstall: boolean;
  hasVapidKey: boolean;
  hasFcmToken: boolean;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<(available: boolean) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    installListeners.forEach((cb) => cb(true));
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installListeners.forEach((cb) => cb(false));
  });
}

export function subscribeInstallPrompt(callback: (available: boolean) => void): () => void {
  installListeners.add(callback);
  callback(Boolean(deferredInstallPrompt));
  return () => {
    installListeners.delete(callback);
  };
}

export async function triggerPwaInstall(): Promise<boolean> {
  if (!deferredInstallPrompt) return false;
  try {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installListeners.forEach((cb) => cb(false));
    return choice.outcome === 'accepted';
  } catch {
    return false;
  }
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    Boolean((window.navigator as any).standalone)
  );
}

export function detectPlatform(): 'pwa' | 'web-mobile' | 'web-desktop' {
  if (isStandaloneApp()) return 'pwa';
  if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) {
    return 'web-mobile';
  }
  return 'web-desktop';
}

export function isDeviceNotificationPrefEnabled(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function getDeviceNotificationStatus(): DeviceNotificationStatus {
  const isIos = isIosDevice();
  const isStandalone = isStandaloneApp();
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const permission: DevicePermissionState = supported ? Notification.permission : 'unsupported';
  const prefEnabled = isDeviceNotificationPrefEnabled();
  let savedToken = '';
  try {
    savedToken = window.localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    savedToken = '';
  }

  return {
    supported,
    permission,
    enabled: supported && permission === 'granted' && prefEnabled,
    isIos,
    isStandalone,
    needsIosInstall: isIos && !isStandalone,
    hasVapidKey: Boolean(VAPID_KEY),
    hasFcmToken: Boolean(savedToken),
  };
}

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/firebase-messaging-sw.js', { scope: '/' })
      .catch((error) => {
        console.warn('Não foi possível registrar o Service Worker de notificações:', error);
        swRegistrationPromise = null;
        return null;
      });
  }
  return swRegistrationPromise;
}

async function hashTokenId(userId: string, token: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(`${userId}:${token}`);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `tok_${hex.slice(0, 32)}`;
    }
  } catch {
    // Fallback
  }
  const safe = token.replace(/[^a-zA-Z0-9]/g, '').slice(-24);
  return `tok_${userId.slice(0, 12)}_${safe}`;
}

export async function syncClientFcmTokenIfAvailable(params: {
  userId: string;
  officeId: string;
  clienteIds: string[];
}): Promise<string | null> {
  if (!VAPID_KEY || typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  try {
    const registration = await registerNotificationServiceWorker();
    if (!registration) return null;

    const messagingMod = await import('firebase/messaging');
    const supported = await messagingMod.isSupported().catch(() => false);
    if (!supported) return null;

    const messaging = messagingMod.getMessaging(app);
    const token = await messagingMod.getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return null;

    const docId = await hashTokenId(params.userId, token);
    await setDoc(
      doc(db, 'push_tokens', docId),
      {
        token,
        userId: params.userId,
        officeId: params.officeId,
        clienteIds: Array.from(new Set(params.clienteIds.filter(Boolean))),
        role: 'cliente',
        platform: detectPlatform(),
        userAgent: navigator.userAgent.slice(0, 180),
        enabled: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // ignora
    }
    return token;
  } catch (error) {
    console.warn('FCM indisponível neste dispositivo (seguindo com alertas locais):', error);
    return null;
  }
}

export async function enableClientDeviceNotifications(params: {
  userId: string;
  officeId: string;
  clienteIds: string[];
}): Promise<{ ok: boolean; permission: DevicePermissionState; fcmActive: boolean; message?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    const msg = isIosDevice() && !isStandaloneApp()
      ? 'No iPhone/iPad, adicione o portal à Tela de Início primeiro (Compartilhar → Adicionar à Tela de Início).'
      : 'Este navegador não suporta notificações do sistema.';
    return { ok: false, permission: 'unsupported', fcmActive: false, message: msg };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      fcmActive: false,
      message:
        permission === 'denied'
          ? 'As notificações foram bloqueadas no navegador. Libere nas configurações do site para ativar.'
          : 'Permissão não concedida.',
    };
  }

  try {
    window.localStorage.setItem(PREF_KEY, '1');
  } catch {
    // ignora
  }

  await registerNotificationServiceWorker();
  const token = await syncClientFcmTokenIfAvailable(params);
  return { ok: true, permission, fcmActive: Boolean(token) };
}

export async function disableClientDeviceNotifications(userId?: string): Promise<void> {
  try {
    window.localStorage.setItem(PREF_KEY, '0');
  } catch {
    // ignora
  }

  if (!userId) return;
  try {
    const savedToken = window.localStorage.getItem(TOKEN_KEY);
    if (savedToken) {
      const docId = await hashTokenId(userId, savedToken);
      await deleteDoc(doc(db, 'push_tokens', docId)).catch(() => {});
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignora
  }
}

export async function showClientDeviceNotification(params: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: params.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: params.tag,
    data: { url: params.url || '/' },
  };

  try {
    const registration = await registerNotificationServiceWorker();
    if (registration && 'showNotification' in registration) {
      await registration.showNotification(params.title, options);
      return true;
    }
    const notif = new Notification(params.title, options);
    notif.onclick = () => {
      window.focus();
      if (params.url) window.location.href = params.url;
      notif.close();
    };
    return true;
  } catch (error) {
    console.warn('Falha ao exibir notificação local no portal:', error);
    return false;
  }
}

export function updateAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(count).catch(() => {});
    } else if (typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // ignora
  }
}

export async function subscribeClientForegroundFcm(
  onReceive: (payload: { title: string; body: string; url?: string; tag?: string }) => void
): Promise<() => void> {
  if (!VAPID_KEY || typeof window === 'undefined') return () => {};
  try {
    const messagingMod = await import('firebase/messaging');
    const supported = await messagingMod.isSupported().catch(() => false);
    if (!supported) return () => {};
    const messaging = messagingMod.getMessaging(app);
    return messagingMod.onMessage(messaging, (payload) => {
      const title = payload.notification?.title || payload.data?.title || 'Portal do Cliente';
      const body = payload.notification?.body || payload.data?.body || '';
      const url = payload.data?.url || payload.fcmOptions?.link;
      const tag = payload.data?.tag;
      onReceive({ title, body, url, tag });
    });
  } catch {
    return () => {};
  }
}
