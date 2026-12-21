'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'staywise_pwa_install_dismissed_v1';

export default function PWARegister() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register service worker in all modern browsers
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch((err) => {
          console.warn('[PWA] Service worker registration failed:', err);
        });
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);

    if (isStandalone) {
      setInstalled(true);
      return;
    }

    const wasDismissed = (() => {
      try {
        return localStorage.getItem(DISMISS_KEY) === 'true';
      } catch {
        return false;
      }
    })();

    // Android / Desktop Chrome & Edge install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (!wasDismissed) {
        setDeferredPrompt(e as BeforeInstallPromptEvent);
      }
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosHint(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // iOS Safari Add-to-Home-Screen hint (only when not installed & not dismissed)
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari && !wasDismissed) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDeferredPrompt(null);
    setShowIosHint(false);
    try {
      localStorage.setItem(DISMISS_KEY, 'true');
    } catch {}
  };

  if (installed || (!deferredPrompt && !showIosHint)) return null;

  return (
    <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40 animate-in fade-in slide-in-from-bottom-2">
      <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#06110c] text-white border border-white/15 shadow-2xl">
        <img
          src="/icons/icon-192x192.png"
          alt="Staywise"
          className="h-10 w-10 rounded-xl shrink-0 border border-white/10"
        />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-extrabold leading-tight">Install Staywise App</div>
          {deferredPrompt ? (
            <p className="text-[11px] text-white/75 leading-snug mt-0.5">
              Fast home-screen access for properties, beds &amp; rent.
            </p>
          ) : (
            <p className="text-[11px] text-white/75 leading-snug mt-0.5 flex items-center gap-1 flex-wrap">
              <span>Tap</span>
              <Share className="h-3 w-3 inline shrink-0" />
              <span>then <b>Add to Home Screen</b></span>
            </p>
          )}
        </div>
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3 py-1.5 rounded-xl bg-[#E8F0EC] text-[#06110c] text-[11px] font-black shrink-0 flex items-center gap-1 cursor-pointer hover:bg-white transition"
          >
            <Download className="h-3 w-3" />
            <span>Install</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="p-1 rounded-full text-white/60 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
