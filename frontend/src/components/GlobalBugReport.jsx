import React, { useState, useEffect } from 'react';
import { X, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from '../api/axios';
import Button from './ui/Button';

/**
 * Feedback & Bug Report modal triggered cleanly from Topbar / Command Palette
 * so it never blocks table action menus or mobile controls.
 */
const GlobalBugReport = ({ open, onClose }) => {
    const [category, setCategory] = useState('BUG');
    const [message, setMessage] = useState('');
    const [status, setStatus] = useState('IDLE'); // IDLE | SENDING | SUCCESS | ERROR

    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setStatus('SENDING');
        try {
            await axios.post('auth/report-bug', { category, message });
            setStatus('SUCCESS');
            setTimeout(() => {
                onClose?.();
                setStatus('IDLE');
                setMessage('');
            }, 1600);
        } catch (err) {
            console.error('Report Failure:', err);
            setStatus('ERROR');
            setTimeout(() => setStatus('IDLE'), 2200);
        }
    };

    const categories = [
        { id: 'BUG', label: 'Bug Report' },
        { id: 'UPLINK', label: 'Connection Issue' },
        { id: 'IDEATION', label: 'Feature Request' },
    ];

    return (
        <AnimatePresence>
            {open && (
                <div
                    className="fixed inset-0 flex items-center justify-center z-[10000] p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 12 }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-2xl"
                    >
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-white/10 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                                    Send Feedback
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Report a bug or suggest an improvement
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Close feedback dialog"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-5">
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">
                                    Category
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {categories.map((cat) => (
                                        <button
                                            key={cat.id}
                                            type="button"
                                            onClick={() => setCategory(cat.id)}
                                            className={`py-2 px-2.5 rounded-xl text-xs font-semibold transition-all border cursor-pointer ${
                                                category === cat.id
                                                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 dark:bg-indigo-500/20 dark:border-indigo-400 dark:text-indigo-300'
                                                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:border-white/10 dark:text-slate-300'
                                            }`}
                                        >
                                            {cat.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">
                                    Details
                                </label>
                                <textarea
                                    required
                                    value={message}
                                    onChange={(e) => setMessage(e.target.value)}
                                    placeholder="Describe the issue or idea..."
                                    className="proto-input min-h-[120px] resize-none"
                                />
                            </div>

                            <Button
                                type="submit"
                                disabled={status !== 'IDLE'}
                                loading={status === 'SENDING'}
                                variant={status === 'ERROR' ? 'danger' : status === 'SUCCESS' ? 'success' : 'primary'}
                                className="w-full"
                            >
                                {status === 'SUCCESS' ? (
                                    <>
                                        <CheckCircle2 size={16} />
                                        Feedback sent
                                    </>
                                ) : status === 'ERROR' ? (
                                    <>
                                        <AlertCircle size={16} />
                                        Failed to send
                                    </>
                                ) : (
                                    <>
                                        <Send size={15} />
                                        Submit feedback
                                    </>
                                )}
                            </Button>
                        </form>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default GlobalBugReport;
