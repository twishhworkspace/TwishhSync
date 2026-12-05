import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

/**
 * Confirmation dialog for irreversible or sensitive user actions.
 */
const ConfirmDialog = ({
    open,
    onClose,
    onConfirm,
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'danger',
    loading = false,
}) => (
    <Modal open={open} onClose={onClose} size="sm">
        <div className="flex items-start gap-4">
            <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    variant === 'danger'
                        ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                        : 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400'
                }`}
            >
                <AlertTriangle size={20} />
            </div>
            <div>
                <h4 className="text-base font-bold font-display text-slate-900 dark:text-white">
                    {title}
                </h4>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {message}
                </p>
            </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
                {cancelLabel}
            </Button>
            <Button variant={variant} size="sm" onClick={onConfirm} loading={loading}>
                {confirmLabel}
            </Button>
        </div>
    </Modal>
);

export default ConfirmDialog;
