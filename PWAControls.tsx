import {useEffect, useState} from 'react';
import {Download, WifiOff} from 'lucide-react';
import type {Language} from '../lib/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const {outcome} = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return isOnline;
}

export function PWAInstallButton({lang}: {lang: Language}) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-xl border border-[#2B7A4B]/30 bg-[#2B7A4B]/10 px-3.5 py-2 text-sm font-semibold text-[#1E5B37] hover:bg-[#2B7A4B]/20 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        {lang === 'hi' ? 'फ़ोन में इंस्टॉल करें' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#784822]/25 bg-white px-3.5 py-2 text-sm font-semibold text-[#23170F] hover:bg-[#F3EAD8] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          {lang === 'hi' ? 'होम स्क्रीन पर जोड़ें' : 'Install on iOS'}
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#FBF7EE] p-6 shadow-xl border border-[#784822]/20">
              <h3 className="text-lg font-bold text-[#23170F]">
                {lang === 'hi' ? 'iPhone / iPad में जोड़ें' : 'Install on iPhone / iPad'}
              </h3>
              <p className="mt-2 text-sm text-[#5C4738] leading-relaxed">
                {lang === 'hi'
                  ? '1. Safari में नीचे Share बटन दबाएँ। 2. "Add to Home Screen" चुनें।'
                  : '1. Tap the Share button in Safari. 2. Scroll down and tap "Add to Home Screen".'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-[#C4512C] py-3 text-sm font-semibold text-white min-h-[44px]"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({lang}: {lang: Language}) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print mb-4 flex items-center gap-2.5 rounded-xl border border-[#D99B00]/40 bg-[#FFF8DC] px-4 py-2.5 text-sm font-medium text-[#5C3D00]"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-[#B45309]" />
      <span>
        {lang === 'hi'
          ? 'ऑफ़लाइन मोड सक्रिय — बिना इंटरनेट भी जाँच, नियम और मार्गदर्शन काम कर रहे हैं।'
          : 'Offline mode active — tap-based check, triage rules, and care guides continue to work.'}
      </span>
    </div>
  );
}
