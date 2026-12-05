import React from 'react';

/**
 * Clean surface container adapted to Crisp Light & Deep Slate Dark themes.
 */
export const Card = ({ children, className = '', onClick, padded = true }) => (
    <div
        onClick={onClick}
        className={`bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-white/[0.08] rounded-2xl shadow-sm transition-all duration-200 ${
            padded ? 'p-4 sm:p-6' : ''
        } ${onClick ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:shadow-md' : ''} ${className}`}
    >
        {children}
    </div>
);

/**
 * Metric card with tabular numerals, semantic accent icon chip, and optional click target.
 */
export const StatCard = ({
    label,
    value,
    hint,
    icon: Icon,
    tone = 'brand',
    onClick,
    active = false,
    className = '',
}) => {
    const iconTones = {
        brand: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
        success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
        warning: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
        danger: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
        neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };

    return (
        <Card
            onClick={onClick}
            className={`${
                active ? 'ring-2 ring-indigo-500/40 border-indigo-400 dark:border-indigo-500/60' : ''
            } ${className}`}
        >
            <div className="flex items-start justify-between gap-2.5 sm:gap-4">
                <div className="min-w-0">
                    <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                        {label}
                    </p>
                    <p className="mt-1.5 sm:mt-2 text-xl sm:text-3xl font-bold font-display text-slate-900 dark:text-white tabular-nums tracking-tight">
                        {value}
                    </p>
                    {hint && (
                        <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                            {hint}
                        </p>
                    )}
                </div>
                {Icon && (
                    <div className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${iconTones[tone] || iconTones.brand}`}>
                        <Icon size={18} className="sm:w-5 sm:h-5" />
                    </div>
                )}
            </div>
        </Card>
    );
};

export default Card;
