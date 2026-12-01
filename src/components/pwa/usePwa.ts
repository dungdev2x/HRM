'use client';

import { useCallback, useEffect, useState } from 'react';

/** Su kien beforeinstallprompt (chua co trong lib.dom) */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type PushState = 'unsupported' | 'disabled' | 'denied' | 'off' | 'on' | 'busy';

export interface PwaState {
  /** Co the hien nut "Cài ứng dụng" (Chrome/Edge/Android) */
  canInstall: boolean;
  /** iOS Safari chua cai: hien huong dan Chia se -> Them vao MH chinh */
  showIosHint: boolean;
  install: () => Promise<void>;
  push: PushState;
  /** Ly do khi push khong dung duoc (hien cho nguoi dung) */
  pushMessage: string | null;
  togglePush: () => Promise<void>;
}

interface PublicKeyResponse {
  success: boolean;
  data?: { enabled: boolean; publicKey: string | null };
}

/** Chuyen khoa VAPID base64url -> Uint8Array cho pushManager.subscribe */
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Bat service worker o production; o dev chi khi NEXT_PUBLIC_ENABLE_SW_DEV=1 (tranh cache gay roi khi phat trien) */
const SW_ENABLED = process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_ENABLE_SW_DEV === '1';

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration('/')) ?? null;
}

/** Dang ky service worker, nut cai ung dung, bat/tat thong bao day tren thiet bi nay */
export function usePwa(): PwaState {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [push, setPush] = useState<PushState>('busy');
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  // Dang ky service worker + bat su kien cai dat
  useEffect(() => {
    if (SW_ENABLED && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err: unknown) => console.warn('[PWA] Đăng ký service worker lỗi', err));
    }
    const onPrompt = (e: Event): void => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = (): void => setDeferred(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setShowIosHint(isIos && !standalone);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Trang thai thong bao day
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setPush('unsupported');
        setPushMessage('Trình duyệt này không hỗ trợ thông báo đẩy');
        return;
      }
      if (!SW_ENABLED) {
        setPush('disabled');
        setPushMessage('Thông báo đẩy chỉ hoạt động ở bản chạy chính thức (production)');
        return;
      }
      try {
        const res = await fetch('/api/push/public-key', { cache: 'no-store' });
        const json = (await res.json()) as PublicKeyResponse;
        if (cancelled) return;
        if (!json.data?.enabled || !json.data.publicKey) {
          setPush('disabled');
          setPushMessage('Quản trị viên chưa cấu hình thông báo đẩy (khóa VAPID)');
          return;
        }
        setPublicKey(json.data.publicKey);
        if (Notification.permission === 'denied') {
          setPush('denied');
          setPushMessage('Bạn đã chặn thông báo cho trang này trong cài đặt trình duyệt');
          return;
        }
        const reg = await getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (!cancelled) {
          setPush(sub ? 'on' : 'off');
          setPushMessage(null);
        }
      } catch {
        if (!cancelled) {
          setPush('disabled');
          setPushMessage('Không kiểm tra được trạng thái thông báo đẩy');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }, [deferred]);

  const togglePush = useCallback(async () => {
    if (push !== 'on' && push !== 'off') return;
    const wasOn = push === 'on';
    setPush('busy');
    try {
      const reg = (await getRegistration()) ?? (await navigator.serviceWorker.ready);
      if (wasOn) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch('/api/push/unsubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
        setPush('off');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPush(permission === 'denied' ? 'denied' : 'off');
        setPushMessage(permission === 'denied' ? 'Bạn đã chặn thông báo cho trang này' : null);
        return;
      }
      if (!publicKey) {
        setPush('disabled');
        return;
      }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) {
        await sub.unsubscribe();
        setPush('off');
        setPushMessage('Không lưu được đăng ký thông báo đẩy');
        return;
      }
      setPush('on');
      setPushMessage(null);
    } catch {
      setPush(wasOn ? 'on' : 'off');
      setPushMessage('Không thay đổi được thông báo đẩy, vui lòng thử lại');
    }
  }, [push, publicKey]);

  return { canInstall: !!deferred, showIosHint, install, push, pushMessage, togglePush };
}
