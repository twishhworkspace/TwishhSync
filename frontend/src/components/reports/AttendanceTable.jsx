import React, { useState, useMemo, useEffect } from 'react';
import { Edit2, Clock, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import Skeleton from '../Skeleton';
import { StatusBadge, EmptyState, Button } from '../ui';

const statusToneMap = {
    PRESENT: 'success',
    LATE: 'warning',
    LEAVE: 'info',
    'WEEKLY OFF': 'brand',
    HOLIDAY: 'info',
    ABSENT: 'danger',
};

const getStatusLabel = (l) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const isWeeklyOff =
        l.status === 'WEEKLY_OFF' ||
        (l.status === 'ABSENT' && l.user?.weeklyOff && days[new Date(l.date || l.checkIn).getDay()] === l.user.weeklyOff);
    if (l.status === 'HOLIDAY') return 'HOLIDAY';
    if (isWeeklyOff) return 'WEEKLY OFF';
    return l.status || 'ABSENT';
};

const AttendanceTable = ({ loading, filtered = [], selectedUser, resolveLoc, offices, onEditLog }) => {
    const [sortBy, setSortBy] = useState('date'); // date | name | duration | status
    const [sortDir, setSortDir] = useState('desc');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);

    const handleSort = (field) => {
        if (sortBy === field) {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortBy(field);
            setSortDir(field === 'date' ? 'desc' : 'asc');
        }
    };

    const sorted = useMemo(() => {
        return [...filtered].sort((a, b) => {
            let av;
            let bv;
            if (sortBy === 'name') {
                av = (a.user?.name || '').toLowerCase();
                bv = (b.user?.name || '').toLowerCase();
            } else if (sortBy === 'duration') {
                av =
                    a.checkIn && a.checkOut && !a.isAutoCheckout
                        ? new Date(a.checkOut) - new Date(a.checkIn)
                        : -1;
                bv =
                    b.checkIn && b.checkOut && !b.isAutoCheckout
                        ? new Date(b.checkOut) - new Date(b.checkIn)
                        : -1;
            } else if (sortBy === 'status') {
                av = getStatusLabel(a);
                bv = getStatusLabel(b);
            } else {
                av = new Date(a.date || a.checkIn || 0).getTime();
                bv = new Date(b.date || b.checkIn || 0).getTime();
            }
            if (av < bv) return sortDir === 'asc' ? -1 : 1;
            if (av > bv) return sortDir === 'asc' ? 1 : -1;
            return 0;
        });
    }, [filtered, sortBy, sortDir]);

    const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const paged = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    useEffect(() => {
        setPage(1);
    }, [filtered.length, selectedUser, pageSize]);

    if (loading) {
        return (
            <div className="p-6 space-y-3">
                {Array(6)
                    .fill(0)
                    .map((_, i) => (
                        <Skeleton key={i} height={46} />
                    ))}
            </div>
        );
    }

    if (sorted.length === 0) {
        return (
            <EmptyState
                icon={Clock}
                title="No attendance logs found"
                description="Try selecting a different date range or employee filter."
            />
        );
    }

    return (
        <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        {selectedUser ? (
                            <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                <th className="py-3.5 px-5">
                                    <button
                                        type="button"
                                        onClick={() => handleSort('date')}
                                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    >
                                        Date <ArrowUpDown size={12} />
                                    </button>
                                </th>
                                <th className="py-3.5 px-4">Check-In</th>
                                <th className="py-3.5 px-4">Check-Out</th>
                                <th className="py-3.5 px-4">
                                    <button
                                        type="button"
                                        onClick={() => handleSort('duration')}
                                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    >
                                        Duration <ArrowUpDown size={12} />
                                    </button>
                                </th>
                                <th className="py-3.5 px-4">Variance</th>
                                <th className="py-3.5 px-5 text-right">
                                    <button
                                        type="button"
                                        onClick={() => handleSort('status')}
                                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    >
                                        Status <ArrowUpDown size={12} />
                                    </button>
                                </th>
                            </tr>
                        ) : (
                            <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                <th className="py-3.5 px-5">
                                    <button
                                        type="button"
                                        onClick={() => handleSort('name')}
                                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    >
                                        Employee <ArrowUpDown size={12} />
                                    </button>
                                </th>
                                <th className="py-3.5 px-4">
                                    <button
                                        type="button"
                                        onClick={() => handleSort('date')}
                                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    >
                                        Date & Time <ArrowUpDown size={12} />
                                    </button>
                                </th>
                                <th className="py-3.5 px-4">Location</th>
                                <th className="py-3.5 px-4">Notes</th>
                                <th className="py-3.5 px-5 text-right">
                                    <button
                                        type="button"
                                        onClick={() => handleSort('status')}
                                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    >
                                        Status <ArrowUpDown size={12} />
                                    </button>
                                </th>
                            </tr>
                        )}
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                        {paged.map((l, i) => {
                            const workHrs =
                                l.checkIn && l.checkOut && !l.isAutoCheckout
                                    ? (new Date(l.checkOut) - new Date(l.checkIn)) / 3600000
                                    : 0;
                            const duration = workHrs > 0 ? `${workHrs.toFixed(1)} hrs` : '--';
                            const varianceValue = workHrs > 0 ? (workHrs - 9).toFixed(2) : null;
                            const variance = varianceValue
                                ? parseFloat(varianceValue) >= 0
                                    ? `+${varianceValue}h`
                                    : `${varianceValue}h`
                                : '--';
                            const statusText = getStatusLabel(l);

                            return (
                                <tr
                                    key={l.id || i}
                                    className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                >
                                    {selectedUser ? (
                                        <>
                                            <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-white">
                                                {new Date(l.date || l.checkIn).toLocaleDateString('en-GB')}
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">
                                                {l.checkIn
                                                    ? new Date(l.checkIn).toLocaleTimeString([], {
                                                          hour: '2-digit',
                                                          minute: '2-digit',
                                                      })
                                                    : '--:--'}
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">
                                                <div>
                                                    {l.checkOut && !l.isAutoCheckout
                                                        ? new Date(l.checkOut).toLocaleTimeString([], {
                                                              hour: '2-digit',
                                                              minute: '2-digit',
                                                          })
                                                        : '--:--'}
                                                </div>
                                                {l.isAutoCheckout && (
                                                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                                        Auto check-out
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-4 font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                                {duration}
                                            </td>
                                            <td
                                                className={`py-3.5 px-4 font-semibold tabular-nums text-xs ${
                                                    varianceValue === null
                                                        ? 'text-slate-400'
                                                        : parseFloat(varianceValue) >= 0
                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                        : 'text-rose-600 dark:text-rose-400'
                                                }`}
                                            >
                                                {variance}
                                            </td>
                                        </>
                                    ) : (
                                        <>
                                            <td className="py-3.5 px-5">
                                                <p className="font-semibold text-slate-900 dark:text-white">
                                                    {l.user?.name}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {l.user?.email}
                                                </p>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                                                    {l.checkIn ? new Date(l.checkIn).toLocaleTimeString() : '--:--'}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {new Date(l.date || l.checkIn || new Date()).toLocaleDateString('en-GB')}
                                                </p>
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                                                {resolveLoc(l, offices)}
                                            </td>
                                            <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                                                {l.isAutoCheckout ? 'Auto checked out' : l.notes || '--'}
                                            </td>
                                        </>
                                    )}
                                    <td className="py-3.5 px-5 text-right">
                                        <div className="inline-flex items-center gap-2">
                                            <StatusBadge tone={statusToneMap[statusText] || 'neutral'}>
                                                {statusText}
                                            </StatusBadge>
                                            {onEditLog && !l.isVirtual && l.id && (
                                                <button
                                                    type="button"
                                                    onClick={() => onEditLog(l)}
                                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 dark:bg-slate-800 dark:hover:bg-indigo-500/20 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                                                    title="Edit Attendance Log"
                                                >
                                                    <Edit2 size={13} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.08]">
                {paged.map((l, i) => {
                    const statusText = getStatusLabel(l);
                    return (
                        <div key={l.id || i} className="p-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                                        {l.user?.name || new Date(l.date || l.checkIn).toLocaleDateString('en-GB')}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {new Date(l.date || l.checkIn || new Date()).toLocaleDateString('en-GB')} •{' '}
                                        {resolveLoc(l, offices)}
                                    </p>
                                </div>
                                <StatusBadge tone={statusToneMap[statusText] || 'neutral'}>{statusText}</StatusBadge>
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                                <span className="font-mono">
                                    In:{' '}
                                    {l.checkIn
                                        ? new Date(l.checkIn).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                          })
                                        : '--'}{' '}
                                    | Out:{' '}
                                    {l.checkOut && !l.isAutoCheckout
                                        ? new Date(l.checkOut).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                          })
                                        : '--'}
                                </span>
                                {onEditLog && !l.isVirtual && l.id && (
                                    <Button size="sm" variant="secondary" onClick={() => onEditLog(l)}>
                                        Edit
                                    </Button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Pagination Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>
                    Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, sorted.length)} of{' '}
                    {sorted.length} records
                </span>
                <div className="flex items-center gap-3">
                    <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
                    >
                        {[15, 30, 50].map((n) => (
                            <option key={n} value={n}>
                                {n} / page
                            </option>
                        ))}
                    </select>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            disabled={currentPage <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                        >
                            <ChevronLeft size={14} />
                        </button>
                        <span className="px-2 font-semibold text-slate-700 dark:text-slate-200">
                            {currentPage} / {totalPages}
                        </span>
                        <button
                            type="button"
                            disabled={currentPage >= totalPages}
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                        >
                            <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
};

export default AttendanceTable;
