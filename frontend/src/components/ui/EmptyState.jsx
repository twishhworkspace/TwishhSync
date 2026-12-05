import React from 'react';
import Button from './Button';

/**
 * Clean centered empty state with icon, concise explanation, and optional CTA.
 */
const EmptyState = ({
    icon: Icon,
    title = 'Nothing here yet',
    description,
    actionLabel,
    onAction,
    className = '',
}) => (
    <div className={`py-12 px-6 text-center flex flex-col items-center justify-center ${className}`}>
        {Icon && (
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-400 dark:text-slate-500 mb-4">
                <Icon size={22} />
            </div>
        )}
        <h4 className="text-sm font-bold font-display text-slate-800 dark:text-slate-100">
            {title}
        </h4>
        {description && (
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                {description}
            </p>
        )}
        {actionLabel && onAction && (
            <Button size="sm" className="mt-4" onClick={onAction}>
                {actionLabel}
            </Button>
        )}
    </div>
);

export default EmptyState;
