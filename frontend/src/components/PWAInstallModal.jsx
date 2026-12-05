import React from 'react';
import { Download, Smartphone, Share, MoreVertical, Monitor } from 'lucide-react';
import { Modal, Button, StatusBadge } from './ui';

/**
 * Shared PWA Install Guide & Instant Prompt modal rendered when `beforeinstallprompt`
 * is either ready for one-click confirmation or requires browser-menu steps (e.g. iOS Safari).
 */
const PWAInstallModal = ({ open, onClose, isInstallable, onInstall }) => {
    const ua = typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';
    const isIOS = /ipad|iphone|ipod/.test(ua) && !window.MSStream;
    const isAndroid = /android/.test(ua);

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Install TwishhSync App"
            subtitle="Launch TwishhSync directly from your home screen or desktop dock"
            size="sm"
            footer={
                <>
                    {isInstallable && (
                        <Button
                            onClick={async () => {
                                await onInstall?.();
                                onClose?.();
                            }}
                        >
                            <Download size={15} /> Install Now
                        </Button>
                    )}
                    <Button variant="secondary" onClick={onClose}>
                        Close
                    </Button>
                </>
            }
        >
            <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {isInstallable && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
                        <span className="font-semibold">Ready for instant 1-click installation!</span>
                        <StatusBadge tone="success">Ready</StatusBadge>
                    </div>
                )}

                <div
                    className={`p-3.5 rounded-xl border ${
                        isIOS
                            ? 'bg-indigo-50/70 border-indigo-200 dark:bg-indigo-500/10 dark:border-indigo-500/25'
                            : 'bg-slate-50 border-slate-200/80 dark:bg-slate-800/60 dark:border-white/10'
                    }`}
                >
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                        <Share size={14} className="text-indigo-600 dark:text-indigo-400" />
                        iPhone / iPad (Safari)
                        {isIOS && <StatusBadge tone="brand">Your Device</StatusBadge>}
                    </p>
                    <p>
                        Tap the <strong>Share</strong> icon in Safari&apos;s toolbar and choose{' '}
                        <strong>Add to Home Screen</strong>.
                    </p>
                </div>

                <div
                    className={`p-3.5 rounded-xl border ${
                        isAndroid
                            ? 'bg-indigo-50/70 border-indigo-200 dark:bg-indigo-500/10 dark:border-indigo-500/25'
                            : 'bg-slate-50 border-slate-200/80 dark:bg-slate-800/60 dark:border-white/10'
                    }`}
                >
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                        <Smartphone size={14} className="text-indigo-600 dark:text-indigo-400" />
                        Android (Chrome / Edge)
                        {isAndroid && <StatusBadge tone="brand">Your Device</StatusBadge>}
                    </p>
                    <p>
                        Tap the browser <MoreVertical size={13} className="inline" /> menu in the top-right and select{' '}
                        <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </p>
                </div>

                <div
                    className={`p-3.5 rounded-xl border ${
                        !isIOS && !isAndroid
                            ? 'bg-indigo-50/70 border-indigo-200 dark:bg-indigo-500/10 dark:border-indigo-500/25'
                            : 'bg-slate-50 border-slate-200/80 dark:bg-slate-800/60 dark:border-white/10'
                    }`}
                >
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                        <Monitor size={14} className="text-indigo-600 dark:text-indigo-400" />
                        Desktop (Chrome / Edge / Brave)
                        {!isIOS && !isAndroid && <StatusBadge tone="brand">Your Device</StatusBadge>}
                    </p>
                    <p>
                        Click the <strong>Install icon</strong> in the right side of the browser address bar (or browser
                        menu → <em>Install TwishhSync</em>).
                    </p>
                </div>
            </div>
        </Modal>
    );
};

export default PWAInstallModal;
