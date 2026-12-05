import React from 'react';

/**
 * Subtle theme-aware architectural dot grid and ambient glow for public pages.
 */
const AmbientBackground = () => (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none">
        <div
            className="absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
            style={{
                backgroundImage: 'radial-gradient(rgba(79, 70, 229, 0.16) 1px, transparent 1px)',
                backgroundSize: '32px 32px',
            }}
        />
        <div className="absolute -top-32 -left-24 w-[480px] h-[480px] bg-indigo-500/10 dark:bg-indigo-500/15 blur-[130px] rounded-full" />
        <div className="absolute top-[45%] -right-24 w-[520px] h-[520px] bg-violet-500/10 dark:bg-violet-600/10 blur-[140px] rounded-full" />
    </div>
);

export default AmbientBackground;
