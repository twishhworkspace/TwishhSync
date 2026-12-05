import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const ToastItem = ({ toast }) => {
    const { removeToast } = useToast();

    const iconMap = {
        success: <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={18} />,
        error: <AlertCircle className="text-rose-600 dark:text-rose-400" size={18} />,
        warning: <AlertTriangle className="text-amber-600 dark:text-amber-400" size={18} />,
        info: <Info className="text-sky-600 dark:text-sky-400" size={18} />,
    };

    const stripeMap = {
        success: 'border-l-4 border-l-emerald-500',
        error: 'border-l-4 border-l-rose-500',
        warning: 'border-l-4 border-l-amber-500',
        info: 'border-l-4 border-l-sky-500',
    };

    const titleMap = {
        success: 'Success',
        error: 'Error',
        warning: 'Attention',
        info: 'Notice',
    };

    return (
        <motion.div
            initial={{ opacity: 0, x: 32, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16 } }}
            layout
            className={`flex items-start gap-3 p-3.5 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-xl min-w-[290px] max-w-md ${
                stripeMap[toast.type] || stripeMap.info
            }`}
        >
            <div className="mt-0.5 shrink-0">{iconMap[toast.type] || iconMap.info}</div>
            <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                    {titleMap[toast.type] || 'Notice'}
                </p>
                <p className="text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
                    {toast.message}
                </p>
            </div>
            <button
                type="button"
                onClick={() => removeToast(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
                <X size={14} />
            </button>
        </motion.div>
    );
};

const ToastContainer = () => {
    const { toasts } = useToast();

    return (
        <div className="fixed bottom-20 lg:bottom-6 right-0 sm:right-6 left-0 sm:left-auto flex flex-col items-center sm:items-end gap-2.5 pointer-events-none px-4 z-[9999]">
            <AnimatePresence>
                {toasts.map((toast) => (
                    <div key={toast.id} className="pointer-events-auto w-full sm:w-auto">
                        <ToastItem toast={toast} />
                    </div>
                ))}
            </AnimatePresence>
        </div>
    );
};

export default ToastContainer;
