import React, { useEffect, useState, useCallback } from 'react';
import axios from '../api/axios';
import {
    MapPin,
    Fingerprint,
    LogOut,
    Navigation,
    Info,
    Calendar,
    AlertCircle,
    WifiOff,
    RefreshCw,
    Trash2,
    Clock,
    CheckCircle2,
    AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import RadarSystem from '../components/RadarSystem';
import Skeleton from '../components/Skeleton';
import { offlineStore } from '../utils/offlineStore';
import { Button, Card, StatusBadge, Modal, ConfirmDialog } from '../components/ui';

const getLocationWithFallback = () =>
    new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(
                new Error(
                    'Geolocation is not supported by this browser or is blocked on non-HTTPS connections.'
                )
            );
            return;
        }

        navigator.geolocation.getCurrentPosition(
            resolve,
            (err) => {
                if (err.code === 1) {
                    reject(new Error('Location permission denied. Please enable location access to punch in.'));
                } else {
                    navigator.geolocation.getCurrentPosition(
                        resolve,
                        (err2) => {
                            if (err2.code === 1) {
                                reject(
                                    new Error('Location permission denied. Please enable location access to punch in.')
                                );
                            } else if (err2.code === 3) {
                                reject(new Error('GPS timed out. Move to an area with clearer signal and retry.'));
                            } else {
                                reject(err2);
                            }
                        },
                        { enableHighAccuracy: false, timeout: 15000, maximumAge: 10000 }
                    );
                }
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
        );
    });

function formatElapsed(startIso, nowMs) {
    if (!startIso) return '00h 00m 00s';
    const diff = Math.max(0, Math.floor((nowMs - new Date(startIso).getTime()) / 1000));
    const hrs = String(Math.floor(diff / 3600)).padStart(2, '0');
    const mins = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const secs = String(diff % 60).padStart(2, '0');
    return `${hrs}h ${mins}m ${secs}s`;
}

const PunchTerminal = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [status, setStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showOutModal, setShowOutModal] = useState(false);
    const [outReason, setOutReason] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [spatialStatus, setSpatialStatus] = useState(null); // null | 'verifying' | 'verified' | 'out' | 'network-error'
    const [gpsAccuracy, setGpsAccuracy] = useState(null);
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [notices, setNotices] = useState([]);
    const [lastAutoCheckout, setLastAutoCheckout] = useState(null);
    const [showReasonModal, setShowReasonModal] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState(null);
    const [nowMs, setNowMs] = useState(Date.now());

    const [pendingPunches, setPendingPunches] = useState([]);
    const [showSyncDrawer, setShowSyncDrawer] = useState(false);
    const [syncingOffline, setSyncingOffline] = useState(false);

    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const fetchPendingPunches = async () => {
        try {
            const list = await offlineStore.getPendingPunches();
            setPendingPunches(list);
        } catch (err) {
            console.error('Failed to load pending punches', err);
        }
    };

    const fetchS = useCallback(async () => {
        if (!navigator.onLine) {
            setLoading(false);
            setRefreshing(false);
            return;
        }
        setRefreshing(true);
        try {
            const r = await axios.get('attendance/status');
            setStatus(r.data?.id ? r.data : null);

            try {
                const historyRes = await axios.get('attendance/history?limit=1');
                const lastRecord = historyRes.data?.[0];
                if (lastRecord && lastRecord.isAutoCheckout && !lastRecord.notes?.includes('Reason:')) {
                    setLastAutoCheckout(lastRecord);
                    setShowReasonModal(true);
                }
            } catch (hErr) {
                console.error('Compliance check skipped', hErr);
            }
        } catch (err) {
            console.error('Status sync failed:', err);
            showToast(err.response?.data?.error || 'Failed to load attendance status.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [showToast]);

    const handleManualSync = async () => {
        if (!navigator.onLine) {
            showToast('Cannot sync while offline.', 'error');
            return;
        }
        setSyncingOffline(true);
        try {
            const queue = await offlineStore.getPendingPunches();
            for (const item of queue) {
                try {
                    const endpoint =
                        item.type === 'check-in'
                            ? 'attendance/check-in'
                            : item.type === 'check-out'
                            ? 'attendance/check-out'
                            : 'out-location/submit';
                    await axios.post(endpoint, { ...item.payload, offlineTimestamp: item.timestamp });
                    await offlineStore.deletePendingPunch(item.id);
                } catch (err) {
                    const st = err.response?.status;
                    if (st >= 400 && st < 500 && st !== 401 && st !== 429) {
                        await offlineStore.deletePendingPunch(item.id);
                        continue;
                    }
                    throw err;
                }
            }
            await fetchPendingPunches();
            await fetchS();
            showToast('Offline queue synchronized.', 'success');
        } catch (err) {
            showToast(err.response?.data?.error || 'Manual sync failed.', 'error');
        } finally {
            setSyncingOffline(false);
        }
    };

    const handleClearQueue = async () => {
        try {
            await offlineStore.clearQueue();
            await fetchPendingPunches();
            setPendingConfirm(null);
            showToast('Offline queue cleared.', 'success');
        } catch {
            showToast('Failed to clear queue.', 'error');
        }
    };

    const fetchNotices = useCallback(async () => {
        try {
            const r = await axios.get('attendance/notices');
            setNotices(r.data || []);
        } catch (err) {
            console.error('Notice sync error', err);
        }
    }, []);

    useEffect(() => {
        const handleStatus = () => {
            setIsOnline(navigator.onLine);
            if (navigator.onLine) {
                setTimeout(() => {
                    fetchPendingPunches();
                    fetchS();
                }, 800);
            }
        };
        window.addEventListener('online', handleStatus);
        window.addEventListener('offline', handleStatus);
        return () => {
            window.removeEventListener('online', handleStatus);
            window.removeEventListener('offline', handleStatus);
        };
    }, [fetchS]);

    useEffect(() => {
        fetchS();
        fetchNotices();
        fetchPendingPunches();
    }, [fetchS, fetchNotices]);

    const handleReasonSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const formData = new FormData(e.target);
            await axios.post('attendance/log-missed-checkout-reason', {
                attendanceId: lastAutoCheckout.id,
                reason: formData.get('reason'),
            });
            showToast('Reason recorded. You may check in now.', 'success');
            setLastAutoCheckout(null);
            setShowReasonModal(false);
            fetchS();
        } catch {
            showToast('Failed to submit reason.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleOutRequest = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const pos = await getLocationWithFallback();
            const locationStr = `${pos.coords.latitude}, ${pos.coords.longitude}`;
            const payload = { reason: outReason, location: locationStr };

            if (!navigator.onLine) {
                await offlineStore.savePendingPunch({ type: 'out-request', payload });
                showToast('Offline mode: Out-of-location request queued for sync.', 'warning');
                setShowOutModal(false);
                setOutReason('');
                fetchPendingPunches();
            } else {
                await axios.post('out-location/submit', payload);
                showToast('Out-of-location request submitted for approval.', 'success');
                setShowOutModal(false);
                setOutReason('');
            }
        } catch (err) {
            showToast(err.response?.data?.error || err.message || 'Request submission failed.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleVerify = async () => {
        if (!navigator.onLine) {
            setSpatialStatus('verified');
            showToast('Offline mode: Location queued for verification upon sync.', 'info');
            return;
        }
        setSpatialStatus('verifying');
        try {
            const pos = await getLocationWithFallback();
            const locationStr = `${pos.coords.latitude}, ${pos.coords.longitude}`;
            const accuracy = pos.coords.accuracy;
            setGpsAccuracy(accuracy ? Math.round(accuracy) : null);

            try {
                const res = await axios.post('attendance/verify', { location: locationStr, accuracy });
                setSpatialStatus(res.data.inRange ? 'verified' : 'out');
                if (res.data.inRange) {
                    showToast('Location verified inside office perimeter.', 'success');
                } else {
                    showToast('Outside authorized office perimeter.', 'warning');
                }
            } catch (apiErr) {
                console.error('API Verification Failure:', apiErr);
                showToast(apiErr.response?.data?.error || 'Connection interrupted during verification.', 'error');
                setSpatialStatus(!apiErr.response ? 'network-error' : null);
            }
        } catch (err) {
            showToast(err.message || 'Unable to verify location.', 'error');
            setSpatialStatus(null);
        }
    };

    const active = !!status && !status.checkOut;
    const isApprovedOut =
        !!status && !status.checkOut && status.status === 'PRESENT' && status.notes?.includes('Out-of-location');

    const fmtIST = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const todayStr = fmtIST(new Date());
    const todayNotices = notices.filter((n) => fmtIST(n.scheduledDate || n.createdAt) === todayStr);
    const liveISTClock = new Date(nowMs).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: 'Asia/Kolkata',
    });

    return (
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
            {/* Offline Banner */}
            {!isOnline && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-semibold">
                    <div className="flex items-center gap-2.5">
                        <WifiOff size={17} />
                        <span>Offline Mode — Punches are saved locally and auto-sync when reconnected.</span>
                    </div>
                    {pendingPunches.length > 0 && (
                        <Button size="sm" variant="secondary" onClick={() => setShowSyncDrawer(true)}>
                            View Queue ({pendingPunches.length})
                        </Button>
                    )}
                </div>
            )}

            {/* Missed Checkout Compliance Alert */}
            {user?.forgotCheckoutCount > 0 && (
                <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25">
                    <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                        <AlertTriangle size={18} />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-rose-800 dark:text-rose-300">
                            Missed Check-Out Warning ({user.forgotCheckoutCount}/3)
                        </h4>
                        <p className="text-xs sm:text-sm text-rose-700/90 dark:text-rose-300/80 mt-0.5 leading-relaxed">
                            {user.forgotCheckoutCount < 3
                                ? 'Please remember to check out before leaving. After 3 missed check-outs, future missed shifts may be marked absent automatically.'
                                : 'Strike limit reached. Future missed check-outs will automatically mark the shift as Absent.'}
                        </p>
                    </div>
                </div>
            )}

            {/* Main 2-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: Interactive Attendance Terminal */}
                <Card className="lg:col-span-7 flex flex-col items-center text-center py-8 sm:py-10 relative overflow-hidden">
                    <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-6 mb-6 border-b border-slate-100 dark:border-white/10">
                        <div className="text-left">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Current Time (IST)
                            </p>
                            <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                                {liveISTClock}
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            {gpsAccuracy !== null && (
                                <StatusBadge tone="neutral">±{gpsAccuracy}m GPS</StatusBadge>
                            )}
                            {loading ? (
                                <Skeleton width={96} height={24} />
                            ) : spatialStatus === 'verified' ? (
                                <StatusBadge tone="success" dot>
                                    {active || isApprovedOut ? 'Shift Active' : 'Inside Perimeter'}
                                </StatusBadge>
                            ) : spatialStatus === 'out' ? (
                                <StatusBadge tone="danger" dot>
                                    Outside Perimeter
                                </StatusBadge>
                            ) : spatialStatus === 'network-error' ? (
                                <StatusBadge tone="warning" dot>
                                    Network Error
                                </StatusBadge>
                            ) : (
                                <StatusBadge tone="brand" dot>
                                    {active ? 'Checked In' : 'Ready to Verify'}
                                </StatusBadge>
                            )}
                        </div>
                    </div>

                    {/* Perimeter Radar Circle */}
                    <div className="relative my-4 w-full max-w-[260px] aspect-square flex items-center justify-center">
                        <RadarSystem />
                        <div
                            className={`w-32 h-32 sm:w-36 sm:h-36 rounded-full flex items-center justify-center border-4 relative z-10 transition-all duration-500 ${
                                active || isApprovedOut
                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 shadow-lg shadow-emerald-500/15'
                                    : spatialStatus === 'out'
                                    ? 'border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'
                                    : spatialStatus === 'network-error'
                                    ? 'border-amber-500 bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400'
                                    : 'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                            }`}
                        >
                            <Fingerprint className={`w-14 h-14 sm:w-16 sm:h-16 ${active ? 'animate-pulse' : ''}`} />
                        </div>
                    </div>

                    {/* Headline Status */}
                    <div className="mt-2 mb-6">
                        <h3 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white">
                            {loading ? (
                                <Skeleton width={180} height={28} />
                            ) : active || isApprovedOut ? (
                                'You are Checked In'
                            ) : spatialStatus === 'verified' ? (
                                'Location Verified'
                            ) : spatialStatus === 'out' ? (
                                'Outside Office Perimeter'
                            ) : (
                                'Verify Your Location'
                            )}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                            {active || isApprovedOut
                                ? `Active shift elapsed: ${formatElapsed(status?.checkIn, nowMs)}`
                                : 'Confirm you are within office range to record your shift'}
                        </p>
                    </div>

                    {/* Action Area */}
                    <div className="w-full max-w-sm space-y-3">
                        {loading ? (
                            <Skeleton width="100%" height={48} />
                        ) : spatialStatus === null || spatialStatus === 'verifying' || spatialStatus === 'network-error' ? (
                            <Button
                                size="lg"
                                loading={spatialStatus === 'verifying'}
                                onClick={handleVerify}
                                className="w-full h-12 text-sm"
                            >
                                <MapPin size={17} />
                                {spatialStatus === 'network-error' ? 'Retry Location Check' : 'Verify Location & Continue'}
                            </Button>
                        ) : spatialStatus === 'verified' ? (
                            <div className="grid grid-cols-2 gap-3">
                                <Button
                                    size="lg"
                                    variant="success"
                                    disabled={active || isApprovedOut || isSubmitting}
                                    loading={isSubmitting && !(active || isApprovedOut)}
                                    onClick={async () => {
                                        setIsSubmitting(true);
                                        try {
                                            const pos = await getLocationWithFallback();
                                            const payload = {
                                                location: `${pos.coords.latitude}, ${pos.coords.longitude}`,
                                                accuracy: pos.coords.accuracy,
                                            };

                                            if (!navigator.onLine) {
                                                await offlineStore.savePendingPunch({ type: 'check-in', payload });
                                                showToast('Offline mode: Check-In queued for sync.', 'warning');
                                                setStatus({ checkIn: new Date(), status: 'PRESENT' });
                                                fetchPendingPunches();
                                            } else {
                                                await axios.post('attendance/check-in', payload);
                                                fetchS();
                                                showToast('Checked in successfully!', 'success');
                                            }
                                        } catch (e) {
                                            console.error('Check-In Error:', e);
                                            showToast(e.response?.data?.error || e.message || 'Check-in failed.', 'error');
                                        } finally {
                                            setIsSubmitting(false);
                                        }
                                    }}
                                    className="h-12"
                                >
                                    <Fingerprint size={17} />
                                    Check In
                                </Button>
                                <Button
                                    size="lg"
                                    variant="danger"
                                    disabled={!(active || isApprovedOut) || isSubmitting}
                                    loading={isSubmitting && (active || isApprovedOut)}
                                    onClick={async () => {
                                        setIsSubmitting(true);
                                        try {
                                            const pos = await getLocationWithFallback();
                                            const payload = {
                                                location: `${pos.coords.latitude}, ${pos.coords.longitude}`,
                                                accuracy: pos.coords.accuracy,
                                            };

                                            if (!navigator.onLine) {
                                                await offlineStore.savePendingPunch({ type: 'check-out', payload });
                                                showToast('Offline mode: Check-Out queued for sync.', 'warning');
                                                setStatus(null);
                                                fetchPendingPunches();
                                            } else {
                                                await axios.post('attendance/check-out', payload);
                                                fetchS();
                                                showToast('Checked out successfully!', 'success');
                                            }
                                        } catch (e) {
                                            console.error('Check-Out Error:', e);
                                            showToast(e.response?.data?.error || e.message || 'Check-out failed.', 'error');
                                        } finally {
                                            setIsSubmitting(false);
                                        }
                                    }}
                                    className="h-12"
                                >
                                    <LogOut size={17} />
                                    Check Out
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
                                    You are currently outside your office radius. Retry GPS check or submit an out-of-location request.
                                </div>
                                <div className="flex gap-2.5">
                                    <Button variant="secondary" size="md" onClick={() => setSpatialStatus(null)} className="flex-1">
                                        <RefreshCw size={15} /> Retry Check
                                    </Button>
                                    <Button variant="primary" size="md" onClick={() => setShowOutModal(true)} className="flex-1">
                                        <Navigation size={15} /> Remote Punch
                                    </Button>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-center gap-3 pt-2">
                            <Button variant="ghost" size="sm" onClick={fetchS}>
                                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                                Refresh Status
                            </Button>

                            {pendingPunches.length > 0 && (
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setShowSyncDrawer(true)}
                                    className="border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300"
                                >
                                    <WifiOff size={14} /> Queue ({pendingPunches.length})
                                </Button>
                            )}
                        </div>
                    </div>
                </Card>

                {/* Right: Shift Details & Today's Broadcasts */}
                <div className="lg:col-span-5 space-y-6">
                    <Card>
                        <div className="flex items-center justify-between mb-5">
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                                <Clock size={17} className="text-indigo-600 dark:text-indigo-400" />
                                Today&apos;s Shift Summary
                            </h3>
                            {active ? (
                                <StatusBadge tone="success" dot>
                                    Active
                                </StatusBadge>
                            ) : (
                                <StatusBadge tone="neutral">Standby</StatusBadge>
                            )}
                        </div>

                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Check-In Time
                                    </p>
                                    <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                                        {loading ? (
                                            <Skeleton width={90} height={22} />
                                        ) : status?.checkIn ? (
                                            new Date(status.checkIn).toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                second: '2-digit',
                                            })
                                        ) : (
                                            '--:--:--'
                                        )}
                                    </p>
                                </div>
                                <CheckCircle2
                                    size={20}
                                    className={status?.checkIn ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'}
                                />
                            </div>

                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Check-Out Time
                                    </p>
                                    <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                                        {loading ? (
                                            <Skeleton width={90} height={22} />
                                        ) : status?.checkOut ? (
                                            new Date(status.checkOut).toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                second: '2-digit',
                                            })
                                        ) : (
                                            '--:--:--'
                                        )}
                                    </p>
                                </div>
                                <LogOut
                                    size={20}
                                    className={status?.checkOut ? 'text-indigo-500' : 'text-slate-300 dark:text-slate-600'}
                                />
                            </div>

                            {status?.notes && (
                                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20">
                                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                                        Notes
                                    </p>
                                    <p className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
                                        {status.notes}
                                    </p>
                                </div>
                            )}
                        </div>
                    </Card>

                    {todayNotices.length > 0 && !loading && (
                        <Card>
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white mb-4">
                                Today&apos;s Notices
                            </h3>
                            <div className="space-y-3">
                                {todayNotices.map((notice) => (
                                    <div
                                        key={notice.id}
                                        className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                                            notice.type === 'HOLIDAY'
                                                ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/20'
                                                : 'bg-indigo-50 border-indigo-200 dark:bg-indigo-500/10 dark:border-indigo-500/20'
                                        }`}
                                    >
                                        <div
                                            className={`p-2 rounded-lg shrink-0 ${
                                                notice.type === 'HOLIDAY'
                                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                                    : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                                            }`}
                                        >
                                            {notice.type === 'HOLIDAY' ? <Calendar size={16} /> : <Info size={16} />}
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                                {notice.title}
                                            </h4>
                                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                                                {notice.message}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>
            </div>

            {/* Out-of-Location Request Modal */}
            <Modal
                open={showOutModal}
                onClose={() => setShowOutModal(false)}
                title="Out-of-Location Check-In"
                subtitle="Submit your GPS location and reason for manager approval"
                size="sm"
            >
                <form onSubmit={handleOutRequest} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Work Reason
                        </label>
                        <textarea
                            name="reason"
                            value={outReason}
                            onChange={(e) => setOutReason(e.target.value)}
                            placeholder="e.g. Client site visit or approved remote workday"
                            required
                            className="proto-input min-h-[110px] resize-none"
                        />
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Submit Request
                    </Button>
                </form>
            </Modal>

            {/* Missed Checkout Compliance Modal */}
            <Modal
                open={showReasonModal}
                onClose={() => {}}
                title="Missed Check-Out Explanation"
                subtitle="Required before starting your next shift"
                size="sm"
            >
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 mb-4 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                    <span>
                        Your shift on{' '}
                        <strong>
                            {lastAutoCheckout?.createdAt
                                ? new Date(lastAutoCheckout.createdAt).toLocaleDateString('en-GB')
                                : '--'}
                        </strong>{' '}
                        was auto-closed. Provide a brief reason to unlock check-in.
                    </span>
                </div>
                <form onSubmit={handleReasonSubmit} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Reason
                        </label>
                        <textarea
                            name="reason"
                            placeholder="e.g. Phone battery died or left site directly after client call"
                            required
                            className="proto-input min-h-[100px] resize-none"
                        />
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Submit & Unlock
                    </Button>
                </form>
            </Modal>

            {/* Offline Sync Queue Modal */}
            <Modal
                open={showSyncDrawer}
                onClose={() => setShowSyncDrawer(false)}
                title="Offline Sync Queue"
                subtitle="Punches recorded offline waiting to sync"
                size="sm"
                footer={
                    <>
                        <Button
                            variant="danger-soft"
                            size="sm"
                            disabled={pendingPunches.length === 0}
                            onClick={() => setPendingConfirm({ type: 'clear-all' })}
                        >
                            <Trash2 size={14} /> Clear
                        </Button>
                        <Button
                            size="sm"
                            loading={syncingOffline}
                            disabled={pendingPunches.length === 0}
                            onClick={handleManualSync}
                        >
                            <RefreshCw size={14} /> Sync Now
                        </Button>
                    </>
                }
            >
                <div className="space-y-3">
                    {pendingPunches.length === 0 ? (
                        <p className="text-center text-sm text-slate-500 py-8">No queued offline actions.</p>
                    ) : (
                        pendingPunches.map((item) => (
                            <div
                                key={item.id}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3"
                            >
                                <div className="min-w-0">
                                    <StatusBadge
                                        tone={
                                            item.type === 'check-in'
                                                ? 'success'
                                                : item.type === 'check-out'
                                                ? 'danger'
                                                : 'warning'
                                        }
                                    >
                                        {item.type}
                                    </StatusBadge>
                                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1.5">
                                        {new Date(item.timestamp).toLocaleString()}
                                    </p>
                                    {item.payload?.reason && (
                                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                                            {item.payload.reason}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPendingConfirm({ type: 'delete-item', id: item.id })}
                                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                    title="Remove item"
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </Modal>

            <ConfirmDialog
                open={Boolean(pendingConfirm)}
                onClose={() => setPendingConfirm(null)}
                title={pendingConfirm?.type === 'clear-all' ? 'Clear Offline Queue?' : 'Remove Queued Punch?'}
                message={
                    pendingConfirm?.type === 'clear-all'
                        ? 'All unsynced offline punches on this device will be permanently removed.'
                        : 'This offline punch entry will be removed from the device queue.'
                }
                confirmLabel="Delete"
                onConfirm={async () => {
                    if (pendingConfirm.type === 'clear-all') {
                        await handleClearQueue();
                    } else {
                        await offlineStore.deletePendingPunch(pendingConfirm.id);
                        setPendingConfirm(null);
                        fetchPendingPunches();
                        showToast('Queued item removed.', 'info');
                    }
                }}
            />
        </div>
    );
};

export default PunchTerminal;
