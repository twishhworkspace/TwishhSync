import React from 'react';
import { TrendingUp, Calendar, Clock, Zap } from 'lucide-react';
import Skeleton from '../Skeleton';
import { Card } from '../ui';

const StatsCards = ({ loading, stats }) => {
    if (!loading && !stats) return null;

    const cards = [
        {
            icon: TrendingUp,
            tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
            label: 'Punctuality',
            val: `${stats?.punctuality ?? 0}%`,
            progress: stats?.punctuality ?? 0,
        },
        {
            icon: Calendar,
            tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
            label: 'Days Covered',
            val: `${stats?.totalDays ?? 0} Days`,
        },
        {
            icon: Clock,
            tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
            label: 'Avg Check-In',
            val: stats?.avgCheckIn || '--:--',
        },
        {
            icon: Zap,
            tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
            label: 'Total Hours',
            val: `${stats?.totalHours || '0'} hrs`,
        },
    ];

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((s, idx) => (
                <Card key={idx}>
                    {loading ? (
                        <div className="space-y-3">
                            <Skeleton width={90} height={14} />
                            <Skeleton width={60} height={28} />
                        </div>
                    ) : (
                        <>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        {s.label}
                                    </p>
                                    <p className="mt-2 text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                                        {s.val}
                                    </p>
                                </div>
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${s.tone}`}>
                                    <s.icon size={18} />
                                </div>
                            </div>
                            {typeof s.progress === 'number' && (
                                <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 mt-3 rounded-full overflow-hidden">
                                    <div
                                        className="bg-indigo-600 dark:bg-indigo-400 h-full transition-all duration-700"
                                        style={{ width: `${s.progress}%` }}
                                    />
                                </div>
                            )}
                        </>
                    )}
                </Card>
            ))}
        </div>
    );
};

export default StatsCards;
