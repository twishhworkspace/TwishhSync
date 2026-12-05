import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from '../api/axios';
import { Calendar, Clock, RefreshCw, FileEdit, X, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/Skeleton';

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

    // Regularization Modal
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
            totalHours: (totalMinutes / 60).toFixed(1)
        };
    }, [logs]);

    const openRegularizeForRow = (log) => {
        const ymd = toISTYMD(log.checkIn);
        setRegDate(ymd);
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
                reason: regReason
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
        <div className="flex-1 flex flex-col gap-8 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
                <div>
                    <h2 className="italic font-black text-2xl md:text-4xl mb-2 uppercase tracking-tighter text-white">
                        My Attendance History
                    </h2>
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.4em]">
                        Last {logs.length} Recorded Shifts (IST)
                    </p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => {
                            setRegDate(toISTYMD(new Date()));
                            setRegIn('09:30');
                            setRegOut('18:30');
                            setRegReason('');
                            setRegModal(true);
                        }}
                        className="btn-primary w-auto px-6 h-12 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest"
                    >
                        <FileEdit size={14} /> Regularize Punch
                    </button>
                    <button
                        onClick={fetchHistory}
                        className="p-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-slate-300"
                        title="Refresh"
                    >
                        <RefreshCw size={16} className={refreshing ? 'animate-spin text-violet-500' : ''} />
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="glass-panel p-5">
                    <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-2 flex items-center gap-2">
                        <Calendar size={13} className="text-violet-400" /> Logs Loaded
                    </p>
                    <p className="text-2xl font-black italic text-white">{loading ? <Skeleton width={40} height={24} /> : summary.total}</p>
                </div>
                <div className="glass-panel p-5">
                    <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-2 flex items-center gap-2">
                        <CheckCircle2 size={13} className="text-emerald-400" /> Present Shifts
                    </p>
                    <p className="text-2xl font-black italic text-emerald-400">{loading ? <Skeleton width={40} height={24} /> : summary.present}</p>
                </div>
                <div className="glass-panel p-5">
                    <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-2 flex items-center gap-2">
                        <AlertTriangle size={13} className="text-amber-400" /> Late Check-Ins
                    </p>
                    <p className="text-2xl font-black italic text-amber-400">{loading ? <Skeleton width={40} height={24} /> : summary.late}</p>
                </div>
                <div className="glass-panel p-5">
                    <p className="text-[9px] font-black uppercase text-slate-500 tracking-widest mb-2 flex items-center gap-2">
                        <Clock size={13} className="text-violet-400" /> Total Hours
                    </p>
                    <p className="text-2xl font-black italic text-white">{loading ? <Skeleton width={50} height={24} /> : `${summary.totalHours}h`}</p>
                </div>
            </div>

            <div className="glass-panel flex-1 overflow-hidden">
                <div className="table-scroll-shield">
                    <table className="w-full">
                        <thead>
                            <tr>
                                <th>Date (IST)</th>
                                <th>Check-In</th>
                                <th>Check-Out</th>
                                <th>Work Hrs</th>
                                <th>Notes</th>
                                <th>Status</th>
                                <th className="text-right pr-6">Correction</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                Array(6).fill(0).map((_, i) => (
                                    <tr key={i}>
                                        <td><Skeleton width={80} height={12} /></td>
                                        <td><Skeleton width={60} height={12} /></td>
                                        <td><Skeleton width={60} height={12} /></td>
                                        <td><Skeleton width={45} height={12} /></td>
                                        <td><Skeleton width={120} height={12} /></td>
                                        <td><Skeleton width={60} height={18} /></td>
                                        <td className="text-right pr-6"><Skeleton width={60} height={18} className="ml-auto" /></td>
                                    </tr>
                                ))
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="text-center py-12 text-[10px] font-black uppercase text-slate-500">
                                        No attendance logs recorded yet.
                                    </td>
                                </tr>
                            ) : (
                                logs.map((l) => {
                                    const hrs = l.checkIn && l.checkOut && !l.isAutoCheckout
                                        ? ((new Date(l.checkOut) - new Date(l.checkIn)) / 3600000).toFixed(2)
                                        : '--';
                                    return (
                                        <tr key={l.id}>
                                            <td className="font-bold text-white text-xs">{formatISTDate(l.checkIn)}</td>
                                            <td className="font-mono text-xs text-slate-200">{formatISTTime(l.checkIn)}</td>
                                            <td className="font-mono text-xs text-slate-200">
                                                {l.isAutoCheckout ? (
                                                    <span className="text-amber-400 text-[10px] font-black uppercase">Auto-Out</span>
                                                ) : (
                                                    formatISTTime(l.checkOut)
                                                )}
                                            </td>
                                            <td className="font-black italic text-violet-400 text-xs">{hrs !== '--' ? `${hrs}h` : '--'}</td>
                                            <td className="text-[11px] text-slate-400 italic max-w-[200px] truncate">{l.notes || '--'}</td>
                                            <td>
                                                <span className={`status-pill ${
                                                    l.status === 'PRESENT' ? 'text-emerald-400 border-emerald-500/20' :
                                                    l.status === 'LATE' ? 'text-amber-400 border-amber-500/20' :
                                                    'text-slate-300 border-white/10'
                                                }`}>
                                                    {l.status}
                                                </span>
                                            </td>
                                            <td className="text-right pr-6">
                                                <button
                                                    type="button"
                                                    onClick={() => openRegularizeForRow(l)}
                                                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-violet-600/20 text-[9px] font-black uppercase tracking-widest text-violet-300 border border-white/10"
                                                >
                                                    Fix Punch
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {regModal && (
                <div className="modal-overlay z-[2000]">
                    <div className="modal-content w-[450px]">
                        <button className="close-btn" onClick={() => setRegModal(false)}><X size={18} /></button>
                        <h3 className="italic font-black uppercase mb-6 text-white">Request Punch Regularization</h3>
                        <form onSubmit={handleRegularizeSubmit} className="space-y-5">
                            <div>
                                <label className="label-proto">Shift Date (IST)</label>
                                <input type="date" value={regDate} onChange={(e) => setRegDate(e.target.value)} required className="proto-input" />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="label-proto">Correct Check-In</label>
                                    <input type="time" value={regIn} onChange={(e) => setRegIn(e.target.value)} required className="proto-input" />
                                </div>
                                <div>
                                    <label className="label-proto">Correct Check-Out</label>
                                    <input type="time" value={regOut} onChange={(e) => setRegOut(e.target.value)} className="proto-input" />
                                </div>
                            </div>
                            <div>
                                <label className="label-proto">Reason</label>
                                <textarea
                                    required
                                    value={regReason}
                                    onChange={(e) => setRegReason(e.target.value)}
                                    placeholder="e.g. Missed punch out during field client call"
                                    className="proto-input min-h-[100px]"
                                />
                            </div>
                            <button type="submit" disabled={submitting} className="btn-primary h-12">
                                {submitting ? <Loader2 className="animate-spin mx-auto size-4" /> : 'SUBMIT REGULARIZATION'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MyHistoryView;

