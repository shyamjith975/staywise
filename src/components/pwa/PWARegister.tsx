'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, MoreVertical, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'staywise_pwa_install_dismissed_v2';

export default function PWARegister() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<'ios-safari' | 'ios-other' | 'android' | 'desktop' | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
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

    const ua = window.navigator.userAgent;
    const isIosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isIosSafari = isIosDevice && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    const isAndroid = /Android/i.test(ua);

    const detectedPlatform = isIosSafari
      ? 'ios-safari'
      : isIosDevice
      ? 'ios-other'
      : isAndroid
      ? 'android'
      : 'desktop';
    setPlatform(detectedPlatform);

    const wasDismissed = (() => {
      try {
        return localStorage.getItem(DISMISS_KEY) === 'true';
      } catch {
        return false;
      }
    })();

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!wasDismissed) {
        setShowBanner(true);
      }
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowBanner(false);
      setShowGuideModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Show helpful install banner on mobile even when browser doesn't fire beforeinstallprompt (iOS Safari/Chrome, etc.)
    if ((isIosDevice || isAndroid) && !wasDismissed) {
      setShowBanner(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallTrigger = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setInstalled(true);
          setShowBanner(false);
          setShowGuideModal(false);
        }
        setDeferredPrompt(null);
        return;
      } catch {
        setDeferredPrompt(null);
      }
    }
    // iOS Safari/Chrome & browsers that block programmatic install show the step-by-step guide
    setShowGuideModal(true);
  };

  const handleDismiss = () => {
    setShowBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, 'true');
    } catch {}
  };

  if (installed || (!showBanner && !showGuideModal)) return null;

  const isIos = platform === 'ios-safari' || platform === 'ios-other';

  return (
    <>
      {showBanner && (
        <div className="fixed bottom-20 sm:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40 animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#06110c] text-white border border-white/15 shadow-2xl">
            <button
              type="button"
              onClick={handleInstallTrigger}
              className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
            >
              <img
                src="/icons/apple-touch-icon.png"
                alt="Staywise"
                className="h-10 w-10 rounded-xl shrink-0 border border-white/15"
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-extrabold leading-tight">Install Staywise App</div>
                <p className="text-[11px] text-white/75 leading-snug mt-0.5 truncate">
                  {deferredPrompt
                    ? 'Tap to install directly on your device'
                    : isIos
                    ? 'Tap for iPhone Home Screen steps'
                    : 'Tap for Android install steps'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleInstallTrigger}
              className="px-3 py-1.5 rounded-xl bg-[#E8F0EC] text-[#06110c] text-[11px] font-black shrink-0 flex items-center gap-1 cursor-pointer hover:bg-white transition"
            >
              {deferredPrompt ? <Download className="h-3 w-3" /> : <Smartphone className="h-3 w-3" />}
              <span>{deferredPrompt ? 'Install' : 'Guide'}</span>
            </button>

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
      )}

      {showGuideModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowGuideModal(false); }}
          className="fixed inset-0 z-50 bg-[#171717]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4 font-sans"
        >
          <div className="w-full max-w-sm bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/apple-touch-icon.png"
                  alt="Staywise"
                  className="h-10 w-10 rounded-xl shrink-0 border border-[#D2DDD7]"
                />
                <div>
                  <h3 className="text-sm font-black text-[#171717]">Add Staywise to Home Screen</h3>
                  <p className="text-[11px] text-[#666666]">
                    {isIos ? 'iPhone / iPad Instructions' : 'Android Chrome Instructions'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="h-8 w-8 rounded-full hover:bg-[#E8F0EC] flex items-center justify-center text-[#666666] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIos ? (
              <div className="space-y-2.5 text-xs text-[#171717]">
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start gap-2.5">
                  <span className="h-5 w-5 rounded-full bg-[#06110c] text-white text-[10px] font-black flex items-center justify-center shrink-0">1</span>
                  <div className="leading-snug">
                    {platform === 'ios-other' ? (
                      <>Tap the <b>Share</b> icon (<Share className="h-3.5 w-3.5 inline mx-0.5" />) in your browser bar (or open this link in <b>Safari</b>).</>
                    ) : (
                      <>Tap Safari&apos;s <b>Share</b> button (<Share className="h-3.5 w-3.5 inline mx-0.5" />) in the bottom bar (or tap <b>⋯ / ≡</b> first on iOS 26).</>
                    )}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start gap-2.5">
                  <span className="h-5 w-5 rounded-full bg-[#06110c] text-white text-[10px] font-black flex items-center justify-center shrink-0">2</span>
                  <div className="leading-snug">
                    Scroll down and tap <b>Add to Home Screen</b> (<PlusSquare className="h-3.5 w-3.5 inline mx-0.5" />).
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start gap-2.5">
                  <span className="h-5 w-5 rounded-full bg-[#06110c] text-white text-[10px] font-black flex items-center justify-center shrink-0">3</span>
                  <div className="leading-snug">
                    Tap <b>Add</b> in the top-right corner. Staywise will launch full-screen from your Home Screen.
                  </div>
                </div>
                <p className="text-[10px] text-[#666666] leading-relaxed px-1">
                  Apple blocks websites from installing apps directly on tap — using Share → Add to Home Screen is required on iOS.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-[#171717]">
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start gap-2.5">
                  <span className="h-5 w-5 rounded-full bg-[#06110c] text-white text-[10px] font-black flex items-center justify-center shrink-0">1</span>
                  <div className="leading-snug">
                    Tap the browser menu (<MoreVertical className="h-3.5 w-3.5 inline" />) in the top-right corner of Chrome.
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start gap-2.5">
                  <span className="h-5 w-5 rounded-full bg-[#06110c] text-white text-[10px] font-black flex items-center justify-center shrink-0">2</span>
                  <div className="leading-snug">
                    Tap <b>Install app</b> (or <b>Add to Home screen</b>).
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-start gap-2.5">
                  <span className="h-5 w-5 rounded-full bg-[#06110c] text-white text-[10px] font-black flex items-center justify-center shrink-0">3</span>
                  <div className="leading-snug">
                    Confirm <b>Install</b> — Staywise will appear on your home screen and app drawer.
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 rounded-2xl bg-[#06110c] text-white text-xs font-bold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
