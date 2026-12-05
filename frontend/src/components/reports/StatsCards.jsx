import React from 'react';
import { TrendingUp, Calendar, Clock, Zap } from 'lucide-react';
import Skeleton from '../Skeleton';

const StatsCards = ({ loading, stats }) => {
    if (!loading && !stats) return null;

    const colorMap = {
        violet: { border: 'border-violet-500/10', text: 'text-violet-500' },
        emerald: { border: 'border-emerald-500/10', text: 'text-emerald-500' },
        amber: { border: 'border-amber-500/10', text: 'text-amber-500' },
        rose: { border: 'border-rose-500/10', text: 'text-rose-500' }
    };

    const cards = [
        { icon: TrendingUp, color: 'violet', label: 'Punctuality', val: (stats?.punctuality ?? 0) + '%' },
        { icon: Calendar, color: 'emerald', label: 'Attendance', val: (stats?.totalDays ?? 0) + ' Days' },
        { icon: Clock, color: 'amber', label: 'Avg Start', val: stats?.avgCheckIn || '--:--' },
        { icon: Zap, color: 'rose', label: 'Total Hours', val: stats?.totalHours || '0 hrs' }
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {cards.map((s, idx) => {
                const theme = colorMap[s.color] || colorMap.violet;
                return (
                <div key={idx} className={`glass-panel p-6 ${theme.border}`}>
                    {loading ? (
                        <>
                            <div className="flex justify-between mb-4">
                                <Skeleton variant="circle" width={18} height={18} />
                                <Skeleton width={60} height={10} />
                            </div>
                            <Skeleton width="40%" height={24} />
                        </>
                    ) : (
                        <>
                            <div className="flex justify-between items-start mb-2">
                                <s.icon className={theme.text} size={18} />
                                <span className={`text-[10px] font-black ${theme.text} uppercase tracking-widest`}>{s.label}</span>
                            </div>
                            <h4 className="text-2xl font-black italic text-white">{s.val}</h4>
                            {idx === 0 && (
                                <div className="w-full bg-white/5 h-1 mt-4 rounded-full overflow-hidden">
                                    <div className="bg-violet-500 h-full transition-all duration-1000" style={{ width: `${stats?.punctuality ?? 0}%` }}></div>
                                </div>
                            )}
                        </>
                    )}
                </div>
                );
            })}
        </div>
    );
};

export default StatsCards;
