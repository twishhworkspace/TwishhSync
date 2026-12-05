import React from 'react';
import { ShieldCheck, Clock, FileText, Settings } from 'lucide-react';

/**
 * Persistent mobile bottom navigation bar tailored for Employee one-handed use.
 */
const MobileBottomNav = ({ user, view, setView }) => {
    if (!user || user.role !== 'EMPLOYEE') return null;

    const items = [
        { id: 'terminal', label: 'Check In', icon: ShieldCheck },
        { id: 'my-history', label: 'History', icon: Clock },
        { id: 'requests', label: 'Requests', icon: FileText },
        { id: 'settings', label: 'Profile', icon: Settings },
    ];

    return (
        <nav
            aria-label="Mobile navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-[140] bg-white/95 dark:bg-slate-950/95 backdrop-blur-lg border-t border-slate-200 dark:border-white/10 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-[0_-4px_20px_rgba(15,23,42,0.06)] dark:shadow-none"
        >
            {items.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => setView(item.id)}
                        className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl min-w-[68px] transition-colors cursor-pointer ${
                            active
                                ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                    >
                        <Icon size={19} strokeWidth={active ? 2.4 : 2} />
                        <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
                    </button>
                );
            })}
        </nav>
    );
};

export default MobileBottomNav;
