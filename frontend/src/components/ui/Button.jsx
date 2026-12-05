import React from 'react';

const VARIANT_CLASSES = {
    primary:
        'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 shadow-sm shadow-indigo-600/20 border border-transparent',
    secondary:
        'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:border-white/10 dark:hover:bg-slate-800',
    ghost:
        'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white border border-transparent',
    danger:
        'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 shadow-sm shadow-rose-600/20 border border-transparent',
    'danger-soft':
        'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-600 hover:text-white hover:border-rose-600 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20 dark:hover:bg-rose-500 dark:hover:text-white',
    success:
        'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 shadow-sm shadow-emerald-600/20 border border-transparent',
};

const SIZE_CLASSES = {
    sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
    md: 'h-10 px-4 text-sm rounded-xl gap-2',
    lg: 'h-12 px-5 text-sm rounded-xl gap-2',
};

/**
 * Reusable accessible button supporting semantic variants, sizes, and loading state.
 */
const Button = ({
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    className = '',
    type = 'button',
    ...props
}) => {
    const vClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
    const sClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

    return (
        <button
            type={type}
            disabled={disabled || loading}
            className={`inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${vClass} ${sClass} ${className}`}
            {...props}
        >
            {loading && (
                <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin shrink-0" />
            )}
            {children}
        </button>
    );
};

export default Button;
