import React, { useEffect, useState, useCallback } from 'react';
import axios from '../api/axios';
import { RefreshCw, Check, X, FileText, Plus } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import Skeleton from '../components/Skeleton';
import { Button, Card, StatusBadge, Modal, EmptyState } from '../components/ui';

const RequestsView = ({ onPendingChange }) => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN' || user?.role === 'SUPER_ADMIN';
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const { showToast } = useToast();
    const [tab, setTab] = useState('PENDING'); // PENDING | HISTORY
    const [requestType, setRequestType] = useState(isAdmin ? 'OUT-LOCATION' : 'LEAVE');

    const [showLeaveModal, setShowLeaveModal] = useState(false);
    const [showOutModal, setShowOutModal] = useState(false);
    const [showRegModal, setShowRegModal] = useState(false);
    const [leaveDates, setLeaveDates] = useState({ start: '', end: '' });
    const [leaveReason, setLeaveReason] = useState('');
    const [outReason, setOutReason] = useState('');
    const [regForm, setRegForm] = useState({
        attendanceDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
        checkInTime: '09:30',
        checkOutTime: '18:30',
        reason: '',
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const fetchR = useCallback(async () => {
        setRefreshing(true);
        try {
            const statusParam = tab === 'PENDING' ? 'PENDING' : 'APPROVED,REJECTED';
            let endpoint;

            if (isAdmin) {
                endpoint =
                    requestType === 'OUT-LOCATION'
                        ? `admin/requests/out-location?status=${statusParam}`
                        : requestType === 'REGULARIZATION'
                        ? `admin/requests/regularization?status=${statusParam}`
                        : `admin/requests/leave?status=${statusParam}`;
            } else {
                endpoint =
                    requestType === 'OUT-LOCATION'
                        ? `out-location/my?status=${statusParam}`
                        : requestType === 'REGULARIZATION'
                        ? `regularization/my?status=${statusParam}`
                        : `leave/my?status=${statusParam}`;
            }

            const r = await axios.get(endpoint);
            setRequests(Array.isArray(r.data) ? r.data : []);
        } catch (err) {
            showToast(err.response?.data?.message || err.response?.data?.error || 'Unable to load requests.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAdmin, tab, requestType, showToast]);

    useEffect(() => {
        fetchR();
    }, [fetchR]);

    const handleAction = async (id, action) => {
        try {
            const endpoint =
                requestType === 'OUT-LOCATION'
                    ? `admin/requests/out-location/${id}/process`
                    : requestType === 'REGULARIZATION'
                    ? `admin/requests/regularization/${id}/process`
                    : `admin/requests/leave/${id}/process`;
            await axios.post(endpoint, { action });
            showToast(`Request ${action === 'APPROVE' ? 'approved' : 'rejected'}.`, 'success');
            fetchR();
            onPendingChange?.();
        } catch (err) {
            showToast(err.response?.data?.error || 'Unable to process request.', 'error');
        }
    };

    const handleLeaveSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await axios.post('leave/submit', {
                startDate: leaveDates.start,
                endDate: leaveDates.end,
                reason: leaveReason,
            });
            showToast('Leave request submitted.', 'success');
            setShowLeaveModal(false);
            setLeaveReason('');
            setLeaveDates({ start: '', end: '' });
            fetchR();
        } catch (err) {
            showToast(err.response?.data?.error || 'Submission failed.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleOutSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await axios.post('out-location/submit', { reason: outReason });
            showToast('Out-of-location request submitted.', 'success');
            setShowOutModal(false);
            setOutReason('');
            fetchR();
        } catch (err) {
            showToast(err.response?.data?.error || 'Submission failed.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRegularizationSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const requestedIn = new Date(`${regForm.attendanceDate}T${regForm.checkInTime}:00+05:30`).toISOString();
            const requestedOut = regForm.checkOutTime
                ? new Date(`${regForm.attendanceDate}T${regForm.checkOutTime}:00+05:30`).toISOString()
                : undefined;
            await axios.post('regularization/submit', {
                attendanceDate: regForm.attendanceDate,
                requestedIn,
                requestedOut,
                reason: regForm.reason,
            });
            showToast('Regularization request submitted.', 'success');
            setShowRegModal(false);
            setRegForm((prev) => ({ ...prev, reason: '' }));
            setRequestType('REGULARIZATION');
            fetchR();
        } catch (err) {
            showToast(err.response?.data?.error || 'Regularization submission failed.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const categories = [
        ...(isAdmin ? [{ id: 'OUT-LOCATION', label: 'Out-of-Office' }] : []),
        { id: 'LEAVE', label: 'Leave Permission' },
        { id: 'REGULARIZATION', label: 'Regularization' },
    ];

    return (
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
            {/* Header & Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        {isAdmin ? 'Approvals & Requests' : 'Leave & Regularization'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {isAdmin
                            ? 'Review team leave, remote punch, and time regularization requests'
                            : 'Submit leave or shift correction requests and track approval status'}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!isAdmin && (
                        <>
                            <Button size="sm" onClick={() => setShowLeaveModal(true)}>
                                <Plus size={14} /> Apply Leave
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => setShowRegModal(true)}>
                                <Plus size={14} /> Regularize
                            </Button>
                        </>
                    )}
                    <Button size="sm" variant="secondary" onClick={fetchR} title="Refresh">
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                    </Button>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
                    {categories.map((cat) => (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => setRequestType(cat.id)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                requestType === cat.id
                                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            {cat.label}
                        </button>
                    ))}
                </div>

                <div className="flex gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
                    <button
                        type="button"
                        onClick={() => setTab('PENDING')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            tab === 'PENDING'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        Pending
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('HISTORY')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            tab === 'HISTORY'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        History
                    </button>
                </div>
            </div>

            {/* Data Card */}
            <Card padded={false} className="overflow-hidden">
                {loading ? (
                    <div className="p-6 space-y-3">
                        {Array(5)
                            .fill(0)
                            .map((_, i) => (
                                <Skeleton key={i} height={48} />
                            ))}
                    </div>
                ) : requests.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title={tab === 'PENDING' ? 'No pending requests' : 'No completed requests yet'}
                        description={
                            tab === 'PENDING'
                                ? 'All requests in this category have been reviewed.'
                                : 'Approved and rejected requests appear here.'
                        }
                    />
                ) : (
                    <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        <th className="py-3.5 px-5">Employee</th>
                                        <th className="py-3.5 px-4">
                                            {requestType === 'LEAVE'
                                                ? 'Leave Period'
                                                : requestType === 'REGULARIZATION'
                                                ? 'Shift & Times'
                                                : 'Submitted'}
                                        </th>
                                        {tab === 'HISTORY' && <th className="py-3.5 px-4">Reviewed</th>}
                                        <th className="py-3.5 px-4">Type</th>
                                        <th className="py-3.5 px-4">Reason</th>
                                        <th className="py-3.5 px-5 text-right">{isAdmin ? 'Action' : 'Status'}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                                    {requests.map((r) => (
                                        <tr
                                            key={r.id}
                                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                        >
                                            <td className="py-3.5 px-5">
                                                <p className="font-semibold text-slate-900 dark:text-white">
                                                    {r.user?.name || user?.name}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {r.user?.sector?.name || 'General'}
                                                </p>
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">
                                                {requestType === 'LEAVE' ? (
                                                    <span>
                                                        {r.startDate ? new Date(r.startDate).toLocaleDateString('en-GB') : '--'} –{' '}
                                                        {r.endDate ? new Date(r.endDate).toLocaleDateString('en-GB') : '--'}
                                                    </span>
                                                ) : requestType === 'REGULARIZATION' ? (
                                                    <div>
                                                        <div>
                                                            {r.attendanceDate
                                                                ? new Date(r.attendanceDate).toLocaleDateString('en-GB', {
                                                                      timeZone: 'Asia/Kolkata',
                                                                  })
                                                                : '--'}
                                                        </div>
                                                        <div className="text-indigo-600 dark:text-indigo-400">
                                                            {r.requestedIn
                                                                ? new Date(r.requestedIn).toLocaleTimeString([], {
                                                                      hour: '2-digit',
                                                                      minute: '2-digit',
                                                                      timeZone: 'Asia/Kolkata',
                                                                  })
                                                                : '--'}{' '}
                                                            →{' '}
                                                            {r.requestedOut
                                                                ? new Date(r.requestedOut).toLocaleTimeString([], {
                                                                      hour: '2-digit',
                                                                      minute: '2-digit',
                                                                      timeZone: 'Asia/Kolkata',
                                                                  })
                                                                : '--'}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span>
                                                        {r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB') : '--'}
                                                    </span>
                                                )}
                                            </td>
                                            {tab === 'HISTORY' && (
                                                <td className="py-3.5 px-4 font-mono text-xs text-slate-500">
                                                    {r.updatedAt ? new Date(r.updatedAt).toLocaleDateString('en-GB') : '--'}
                                                </td>
                                            )}
                                            <td className="py-3.5 px-4">
                                                <StatusBadge tone={requestType === 'LEAVE' ? 'warning' : 'brand'}>
                                                    {requestType}
                                                </StatusBadge>
                                            </td>
                                            <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs break-words">
                                                {r.reason || '--'}
                                            </td>
                                            <td className="py-3.5 px-5 text-right">
                                                {r.status === 'PENDING' ? (
                                                    isAdmin ? (
                                                        <div className="flex gap-2 justify-end">
                                                            <Button
                                                                size="sm"
                                                                variant="success"
                                                                onClick={() => handleAction(r.id, 'APPROVE')}
                                                                title="Approve"
                                                            >
                                                                <Check size={14} /> Approve
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="danger-soft"
                                                                onClick={() => handleAction(r.id, 'REJECT')}
                                                                title="Reject"
                                                            >
                                                                <X size={14} />
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <StatusBadge tone="warning">Pending</StatusBadge>
                                                    )
                                                ) : (
                                                    <StatusBadge tone={r.status === 'APPROVED' ? 'success' : 'danger'}>
                                                        {r.status}
                                                    </StatusBadge>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.08]">
                            {requests.map((r) => (
                                <div key={r.id} className="p-4 space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                                                {r.user?.name || user?.name}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {r.user?.sector?.name || 'General'}
                                            </p>
                                        </div>
                                        <StatusBadge
                                            tone={
                                                r.status === 'APPROVED'
                                                    ? 'success'
                                                    : r.status === 'REJECTED'
                                                    ? 'danger'
                                                    : 'warning'
                                            }
                                        >
                                            {r.status}
                                        </StatusBadge>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-300">{r.reason || '--'}</p>
                                    {r.status === 'PENDING' && isAdmin && (
                                        <div className="flex gap-2 pt-1">
                                            <Button
                                                size="sm"
                                                variant="success"
                                                className="flex-1"
                                                onClick={() => handleAction(r.id, 'APPROVE')}
                                            >
                                                <Check size={14} /> Approve
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="danger-soft"
                                                className="flex-1"
                                                onClick={() => handleAction(r.id, 'REJECT')}
                                            >
                                                <X size={14} /> Reject
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </Card>

            {/* Leave Modal */}
            <Modal
                open={showLeaveModal}
                onClose={() => setShowLeaveModal(false)}
                title="Apply for Leave"
                subtitle="Select your leave dates and provide a brief reason"
                size="sm"
            >
                <form onSubmit={handleLeaveSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Start Date
                            </label>
                            <input
                                type="date"
                                value={leaveDates.start}
                                onChange={(e) => setLeaveDates({ ...leaveDates, start: e.target.value })}
                                required
                                className="proto-input"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                End Date
                            </label>
                            <input
                                type="date"
                                value={leaveDates.end}
                                onChange={(e) => setLeaveDates({ ...leaveDates, end: e.target.value })}
                                required
                                className="proto-input"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Reason
                        </label>
                        <textarea
                            value={leaveReason}
                            onChange={(e) => setLeaveReason(e.target.value)}
                            placeholder="Briefly explain your leave request..."
                            required
                            className="proto-input min-h-[100px] resize-none"
                        />
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Submit Leave Request
                    </Button>
                </form>
            </Modal>

            {/* Out-of-Location Modal */}
            <Modal
                open={showOutModal}
                onClose={() => setShowOutModal(false)}
                title="Out-of-Location Request"
                size="sm"
            >
                <form onSubmit={handleOutSubmit} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Reason
                        </label>
                        <textarea
                            value={outReason}
                            onChange={(e) => setOutReason(e.target.value)}
                            placeholder="Explain why you are punching outside the office zone..."
                            required
                            className="proto-input min-h-[100px] resize-none"
                        />
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Submit Request
                    </Button>
                </form>
            </Modal>

            {/* Regularization Modal */}
            <Modal
                open={showRegModal}
                onClose={() => setShowRegModal(false)}
                title="Regularize Attendance"
                subtitle="Request corrected Check-In / Check-Out timestamps (IST)"
                size="sm"
            >
                <form onSubmit={handleRegularizationSubmit} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Shift Date (IST)
                        </label>
                        <input
                            type="date"
                            value={regForm.attendanceDate}
                            onChange={(e) => setRegForm({ ...regForm, attendanceDate: e.target.value })}
                            required
                            className="proto-input"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Check-In Time
                            </label>
                            <input
                                type="time"
                                value={regForm.checkInTime}
                                onChange={(e) => setRegForm({ ...regForm, checkInTime: e.target.value })}
                                required
                                className="proto-input"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Check-Out Time
                            </label>
                            <input
                                type="time"
                                value={regForm.checkOutTime}
                                onChange={(e) => setRegForm({ ...regForm, checkOutTime: e.target.value })}
                                className="proto-input"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Reason
                        </label>
                        <textarea
                            value={regForm.reason}
                            onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })}
                            placeholder="Explain missed check-in / check-out..."
                            required
                            className="proto-input min-h-[90px] resize-none"
                        />
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Submit Regularization
                    </Button>
                </form>
            </Modal>
        </div>
    );
};

export default RequestsView;
