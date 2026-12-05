import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from '../api/axios';
import { Calendar, Clock, RefreshCw, FileEdit, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/Skeleton';
import { Button, Card, StatCard, StatusBadge, Modal, EmptyState } from '../components/ui';

function toISTYMD(value) {
    const d = value ? new Date(value) : new Date();
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatISTDate(value) {
    if (!value) return '--';
    return new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
}

function formatISTTime(value) {
    if (!value) return '--:--';
    return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

const MyHistoryView = () => {
    const { showToast } = useToast();
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [regModal, setRegModal] = useState(false);
    const [regDate, setRegDate] = useState(() => toISTYMD(new Date()));
    const [regIn, setRegIn] = useState('09:30');
    const [regOut, setRegOut] = useState('18:30');
    const [regReason, setRegReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchHistory = useCallback(async () => {
        setRefreshing(true);
        try {
            const res = await axios.get('attendance/history?limit=100');
            setLogs(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            showToast(err.response?.data?.error || 'Unable to load your attendance history.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [showToast]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    const summary = useMemo(() => {
        let present = 0;
        let late = 0;
        let totalMinutes = 0;
        logs.forEach((l) => {
            if (l.status === 'PRESENT' || l.status === 'LATE') present++;
            if (l.status === 'LATE') late++;
            if (l.checkIn && l.checkOut && !l.isAutoCheckout) {
                totalMinutes += Math.max(0, (new Date(l.checkOut) - new Date(l.checkIn)) / 60000);
            }
        });
        return {
            total: logs.length,
            present,
            late,
            totalHours: (totalMinutes / 60).toFixed(1),
        };
    }, [logs]);

    const openRegularizeForRow = (log) => {
        setRegDate(toISTYMD(log.checkIn));
        setRegIn('09:30');
        setRegOut('18:30');
        setRegReason('');
        setRegModal(true);
    };

    const handleRegularizeSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const requestedIn = new Date(`${regDate}T${regIn}:00+05:30`).toISOString();
            const requestedOut = regOut ? new Date(`${regDate}T${regOut}:00+05:30`).toISOString() : undefined;
            await axios.post('regularization/submit', {
                attendanceDate: regDate,
                requestedIn,
                requestedOut,
                reason: regReason,
            });
            showToast('Regularization request submitted for admin approval.', 'success');
            setRegModal(false);
            setRegReason('');
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to submit regularization request.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        My Attendance History
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Showing your last {logs.length} recorded shifts (IST)
                    </p>
                </div>
                <div className="flex items-center gap-2.5">
                    <Button
                        onClick={() => {
                            setRegDate(toISTYMD(new Date()));
                            setRegIn('09:30');
                            setRegOut('18:30');
                            setRegReason('');
                            setRegModal(true);
                        }}
                    >
                        <FileEdit size={15} /> Regularize Punch
                    </Button>
                    <Button variant="secondary" onClick={fetchHistory} title="Refresh">
                        <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
                    </Button>
                </div>
            </div>

            {/* KPI Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    label="Shifts Loaded"
                    value={loading ? '--' : summary.total}
                    icon={Calendar}
                    tone="brand"
                />
                <StatCard
                    label="Present Shifts"
                    value={loading ? '--' : summary.present}
                    icon={CheckCircle2}
                    tone="success"
                />
                <StatCard
                    label="Late Check-Ins"
                    value={loading ? '--' : summary.late}
                    icon={AlertTriangle}
                    tone="warning"
                />
                <StatCard
                    label="Total Hours"
                    value={loading ? '--' : `${summary.totalHours}h`}
                    icon={Clock}
                    tone="brand"
                />
            </div>

            {/* Desktop Table + Mobile Card List */}
            <Card padded={false} className="overflow-hidden">
                {loading ? (
                    <div className="p-6 space-y-3">
                        {Array(5)
                            .fill(0)
                            .map((_, i) => (
                                <Skeleton key={i} height={44} />
                            ))}
                    </div>
                ) : logs.length === 0 ? (
                    <EmptyState
                        icon={Clock}
                        title="No attendance logs yet"
                        description="Check in from the terminal to start tracking your daily shifts."
                    />
                ) : (
                    <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        <th className="py-3.5 px-5">Date (IST)</th>
                                        <th className="py-3.5 px-4">Check-In</th>
                                        <th className="py-3.5 px-4">Check-Out</th>
                                        <th className="py-3.5 px-4">Work Hrs</th>
                                        <th className="py-3.5 px-4">Notes</th>
                                        <th className="py-3.5 px-4">Status</th>
                                        <th className="py-3.5 px-5 text-right">Correction</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                                    {logs.map((l) => {
                                        const hrs =
                                            l.checkIn && l.checkOut && !l.isAutoCheckout
                                                ? ((new Date(l.checkOut) - new Date(l.checkIn)) / 3600000).toFixed(2)
                                                : '--';
                                        const tone =
                                            l.status === 'PRESENT'
                                                ? 'success'
                                                : l.status === 'LATE'
                                                ? 'warning'
                                                : 'neutral';
                                        return (
                                            <tr
                                                key={l.id}
                                                className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                            >
                                                <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-white">
                                                    {formatISTDate(l.checkIn)}
                                                </td>
                                                <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">
                                                    {formatISTTime(l.checkIn)}
                                                </td>
                                                <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">
                                                    {l.isAutoCheckout ? (
                                                        <StatusBadge tone="warning">Auto-Out</StatusBadge>
                                                    ) : (
                                                        formatISTTime(l.checkOut)
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4 font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                                    {hrs !== '--' ? `${hrs}h` : '--'}
                                                </td>
                                                <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 max-w-[220px] truncate">
                                                    {l.notes || '--'}
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <StatusBadge tone={tone}>{l.status}</StatusBadge>
                                                </td>
                                                <td className="py-3.5 px-5 text-right">
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => openRegularizeForRow(l)}
                                                    >
                                                        Fix Punch
                                                    </Button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.08]">
                            {logs.map((l) => {
                                const hrs =
                                    l.checkIn && l.checkOut && !l.isAutoCheckout
                                        ? ((new Date(l.checkOut) - new Date(l.checkIn)) / 3600000).toFixed(2)
                                        : '--';
                                const tone =
                                    l.status === 'PRESENT' ? 'success' : l.status === 'LATE' ? 'warning' : 'neutral';
                                return (
                                    <div key={l.id} className="p-4 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                                                {formatISTDate(l.checkIn)}
                                            </span>
                                            <StatusBadge tone={tone}>{l.status}</StatusBadge>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 rounded-xl p-2.5">
                                            <div>
                                                <span className="text-slate-400 block">In</span>
                                                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                                    {formatISTTime(l.checkIn)}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="text-slate-400 block">Out</span>
                                                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                                    {l.isAutoCheckout ? 'Auto' : formatISTTime(l.checkOut)}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="text-slate-400 block">Hours</span>
                                                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                                    {hrs !== '--' ? `${hrs}h` : '--'}
                                                </span>
                                            </div>
                                        </div>
                                        {l.notes && (
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{l.notes}</p>
                                        )}
                                        <div className="flex justify-end">
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => openRegularizeForRow(l)}
                                            >
                                                Fix Punch
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </Card>

            {/* Regularization Modal */}
            <Modal
                open={regModal}
                onClose={() => setRegModal(false)}
                title="Request Punch Regularization"
                subtitle="Propose corrected shift times for manager review"
                size="sm"
            >
                <form onSubmit={handleRegularizeSubmit} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Shift Date (IST)
                        </label>
                        <input
                            type="date"
                            value={regDate}
                            onChange={(e) => setRegDate(e.target.value)}
                            required
                            className="proto-input"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Correct Check-In
                            </label>
                            <input
                                type="time"
                                value={regIn}
                                onChange={(e) => setRegIn(e.target.value)}
                                required
                                className="proto-input"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Correct Check-Out
                            </label>
                            <input
                                type="time"
                                value={regOut}
                                onChange={(e) => setRegOut(e.target.value)}
                                className="proto-input"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Reason
                        </label>
                        <textarea
                            required
                            value={regReason}
                            onChange={(e) => setRegReason(e.target.value)}
                            placeholder="e.g. Missed check-out during field client call"
                            className="proto-input min-h-[100px] resize-none"
                        />
                    </div>
                    <Button type="submit" loading={submitting} className="w-full" size="lg">
                        Submit Regularization
                    </Button>
                </form>
            </Modal>
        </div>
    );
};

export default MyHistoryView;
