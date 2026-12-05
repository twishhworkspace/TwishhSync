import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

const MAX_WIDTHS = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
};

/**
 * Accessible, viewport-clamped modal dialog with Escape-key and backdrop dismissal.
 */
const Modal = ({
    open,
    onClose,
    title,
    subtitle,
    size = 'md',
    children,
    footer,
    className = '',
}) => {
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    const widthClass = MAX_WIDTHS[size] || MAX_WIDTHS.md;

    return (
        <AnimatePresence>
            {open && (
                <div
                    className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
                    onClick={onClose}
                    role="dialog"
                    aria-modal="true"
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 8 }}
                        transition={{ duration: 0.16, ease: 'easeOut' }}
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full ${widthClass} max-h-[calc(100vh-2rem)] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden ${className}`}
                    >
                        {(title || onClose) && (
                            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-white/10 shrink-0">
                                <div className="min-w-0">
                                    {title && (
                                        <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white tracking-tight">
                                            {title}
                                        </h3>
                                    )}
                                    {subtitle && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {subtitle}
                                        </p>
                                    )}
                                </div>
                                {onClose && (
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        aria-label="Close modal"
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors shrink-0"
                                    >
                                        <X size={18} />
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 custom-scrollbar">
                            {children}
                        </div>

                        {footer && (
                            <div className="px-5 sm:px-6 py-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/40 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                                {footer}
                            </div>
                        )}
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default Modal;
