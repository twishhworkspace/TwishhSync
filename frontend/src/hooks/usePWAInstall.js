import { useState, useEffect, useCallback } from 'react';

const checkStandalone = () =>
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);

// Early module-level listener in case index.html hasn't captured it yet
if (typeof window !== 'undefined') {
    window.__twishhPWA = window.__twishhPWA || { prompt: null, installed: false };
    if (!window.__twishhPWAInit) {
        window.__twishhPWAInit = true;
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            window.__twishhPWA.prompt = e;
            window.dispatchEvent(new CustomEvent('twishh-pwa-update'));
        });
        window.addEventListener('appinstalled', () => {
            window.__twishhPWA.prompt = null;
            window.__twishhPWA.installed = true;
            window.dispatchEvent(new CustomEvent('twishh-pwa-update'));
        });
    }
}

/**
 * Shared PWA installation hook backed by an eager global `beforeinstallprompt` store
 * so prompts captured before lazy views mount are never lost.
 */
export const usePWAInstall = () => {
    const [deferredPrompt, setDeferredPrompt] = useState(() =>
        typeof window !== 'undefined' ? window.__twishhPWA?.prompt || null : null
    );
    const [isStandalone, setIsStandalone] = useState(() => checkStandalone());
    const [isInstalled, setIsInstalled] = useState(() =>
        typeof window !== 'undefined' ? Boolean(window.__twishhPWA?.installed) : false
    );

    useEffect(() => {
        const sync = () => {
            setDeferredPrompt(window.__twishhPWA?.prompt || null);
            setIsInstalled(Boolean(window.__twishhPWA?.installed));
            setIsStandalone(checkStandalone());
        };

        sync();
        window.addEventListener('twishh-pwa-update', sync);

        const mq = window.matchMedia('(display-mode: standalone)');
        mq.addEventListener?.('change', sync);

        return () => {
            window.removeEventListener('twishh-pwa-update', sync);
            mq.removeEventListener?.('change', sync);
        };
    }, []);

    const isInstallable = Boolean(deferredPrompt) && !isStandalone && !isInstalled;

    const installPWA = useCallback(async () => {
        const promptEvent = window.__twishhPWA?.prompt || deferredPrompt;
        if (!promptEvent) {
            return { ok: false, reason: 'no-prompt' };
        }

        try {
            await promptEvent.prompt();
            const choice = await promptEvent.userChoice;
            window.__twishhPWA.prompt = null;
            if (choice?.outcome === 'accepted') {
                window.__twishhPWA.installed = true;
            }
            window.dispatchEvent(new CustomEvent('twishh-pwa-update'));
            return { ok: true, outcome: choice?.outcome || 'dismissed' };
        } catch (err) {
            console.error('[PWA] Install prompt failed:', err);
            return { ok: false, reason: 'error', error: err };
        }
    }, [deferredPrompt]);

    return { isInstallable, isStandalone, isInstalled, installPWA };
};
