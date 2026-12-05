import React, { useState, useEffect, useCallback } from 'react';
import axios from '../api/axios';
import { Bell, Calendar, Plus, Trash2, Megaphone, Info } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/Skeleton';
import { Button, Card, StatusBadge, Modal, ConfirmDialog, EmptyState } from '../components/ui';

const NoticesView = () => {
    const { showToast } = useToast();
    const [notices, setNotices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [isSaving, setIsSaving] = useState(false);

    const [formData, setFormData] = useState({
        title: '',
        message: '',
        type: 'NOTICE',
        scheduledDate: '',
    });

    const fetchNotices = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axios.get('admin/notices');
            setNotices(Array.isArray(res.data) ? res.data : []);
        } catch {
            showToast('Failed to fetch notices.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        fetchNotices();
    }, [fetchNotices]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await axios.post('admin/notices', {
                ...formData,
                scheduledDate: formData.scheduledDate || undefined,
            });
            showToast('Announcement published.', 'success');
            setShowAddModal(false);
            setFormData({ title: '', message: '', type: 'NOTICE', scheduledDate: '' });
            fetchNotices();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to publish notice.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        try {
            await axios.delete(`admin/notices/${id}`);
            showToast('Notice removed.', 'info');
            setConfirmDeleteId(null);
            fetchNotices();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to delete notice.', 'error');
        }
    };

    return (
        <div className="max-w-6xl mx-auto flex flex-col gap-6 pb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Notices & Holidays
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Publish company announcements, shift alerts, and scheduled holidays
                    </p>
                </div>

                <Button onClick={() => setShowAddModal(true)}>
                    <Plus size={15} /> New Notice
                </Button>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {[...Array(4)].map((_, i) => (
                        <Card key={i} className="space-y-4">
                            <Skeleton width="45%" height={20} />
                            <Skeleton height={72} />
                            <Skeleton width="30%" height={14} />
                        </Card>
                    ))}
                </div>
            ) : notices.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={Megaphone}
                        title="No notices posted yet"
                        description="Create a company notice or holiday reminder to notify your team."
                        actionLabel="Create Notice"
                        onAction={() => setShowAddModal(true)}
                    />
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {notices.map((notice) => {
                        const isHoliday = notice.type === 'HOLIDAY';
                        return (
                            <Card
                                key={notice.id}
                                className={`relative border-l-4 ${
                                    isHoliday ? 'border-l-emerald-500' : 'border-l-indigo-500'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-3 mb-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div
                                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                                isHoliday
                                                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                                                    : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400'
                                            }`}
                                        >
                                            {isHoliday ? <Calendar size={18} /> : <Bell size={18} />}
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white truncate">
                                                {notice.title}
                                            </h3>
                                            <StatusBadge tone={isHoliday ? 'success' : 'brand'} className="mt-1">
                                                {notice.type}
                                            </StatusBadge>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(notice.id)}
                                        aria-label="Delete notice"
                                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>

                                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap mb-4">
                                    {notice.message}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-white/10">
                                    <span className="inline-flex items-center gap-1.5">
                                        <Info size={13} />
                                        Posted: {new Date(notice.createdAt).toLocaleDateString('en-GB')}
                                    </span>
                                    {notice.scheduledDate && (
                                        <StatusBadge tone="success">
                                            <Calendar size={12} />
                                            Event: {new Date(notice.scheduledDate).toLocaleDateString('en-GB')}
                                        </StatusBadge>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Modal
                open={showAddModal}
                onClose={() => setShowAddModal(false)}
                title="Create Announcement"
                subtitle="Broadcast a notice or scheduled holiday to all employees"
                size="md"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Type
                            </label>
                            <select
                                value={formData.type}
                                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                                className="proto-input"
                            >
                                <option value="NOTICE">General Notice</option>
                                <option value="HOLIDAY">Holiday Announcement</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Event Date (Optional)
                            </label>
                            <input
                                type="date"
                                value={formData.scheduledDate}
                                onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
                                className="proto-input"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Title
                        </label>
                        <input
                            type="text"
                            value={formData.title}
                            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                            placeholder="e.g. Republic Day Holiday"
                            required
                            className="proto-input"
                        />
                    </div>

                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Message
                        </label>
                        <textarea
                            value={formData.message}
                            onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                            className="proto-input min-h-[120px] resize-none"
                            placeholder="Write the announcement details..."
                            required
                        />
                    </div>

                    <Button type="submit" loading={isSaving} className="w-full" size="lg">
                        Publish Announcement
                    </Button>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(confirmDeleteId)}
                onClose={() => setConfirmDeleteId(null)}
                onConfirm={() => handleDelete(confirmDeleteId)}
                title="Remove Announcement?"
                message="This notice or holiday entry will be removed from all employee dashboards."
                confirmLabel="Remove"
            />
        </div>
    );
};

export default NoticesView;
