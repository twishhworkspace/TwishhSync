import React, { useEffect, useState } from 'react';
import axios from '../api/axios';
import { MessageSquare, Plus, ChevronRight, User, Shield } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/Skeleton';
import { Button, Card, StatusBadge, Modal, EmptyState } from '../components/ui';

const CompanySupportView = () => {
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showNewModal, setShowNewModal] = useState(false);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [subject, setSubject] = useState('');
    const [description, setDescription] = useState('');
    const [priority, setPriority] = useState('NORMAL');
    const [sending, setSending] = useState(false);
    const { showToast } = useToast();

    const fetchTickets = async () => {
        try {
            const r = await axios.get('admin/tickets');
            setTickets(Array.isArray(r.data) ? r.data : []);
        } catch (err) {
            console.error('Ticket Fetch Failure:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!subject.trim() || !description.trim()) return;
        setSending(true);
        try {
            await axios.post('admin/tickets', { subject, description, priority });
            showToast('Support ticket submitted.', 'success');
            setShowNewModal(false);
            setSubject('');
            setDescription('');
            fetchTickets();
        } catch (err) {
            showToast(err.response?.data?.error || 'Unable to create ticket.', 'error');
        } finally {
            setSending(false);
        }
    };

    useEffect(() => {
        fetchTickets();
    }, []);

    if (loading) {
        return (
            <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                {Array(4)
                    .fill(0)
                    .map((_, i) => (
                        <Card key={i} className="space-y-3">
                            <Skeleton width="40%" height={16} />
                            <Skeleton width="75%" height={22} />
                            <Skeleton height={42} />
                        </Card>
                    ))}
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Technical Support
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Submit support tickets and track replies from the platform team
                    </p>
                </div>
                <Button onClick={() => setShowNewModal(true)}>
                    <Plus size={15} /> New Ticket
                </Button>
            </div>

            {tickets.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={Shield}
                        title="No open support tickets"
                        description="Need help with geofencing, billing, or employee onboarding? Open a ticket anytime."
                        actionLabel="Open Ticket"
                        onAction={() => setShowNewModal(true)}
                    />
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {tickets.map((t) => (
                        <Card key={t.id} onClick={() => setSelectedTicket(t)} className="flex flex-col justify-between gap-4">
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-3">
                                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                        <MessageSquare size={14} className="text-indigo-500" />
                                        <span className="font-semibold">{t.priority} Priority</span>
                                        <span>•</span>
                                        <span className="font-mono">
                                            {new Date(t.createdAt || Date.now()).toLocaleDateString('en-GB')}
                                        </span>
                                    </div>
                                    <StatusBadge tone={t.status === 'OPEN' ? 'warning' : 'success'}>
                                        {t.status}
                                    </StatusBadge>
                                </div>

                                <h4 className="text-base font-bold font-display text-slate-900 dark:text-white mb-1.5 truncate">
                                    {t.subject || 'Untitled Ticket'}
                                </h4>
                                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                    {t.description}
                                </p>
                            </div>

                            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10 text-xs">
                                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
                                    <User size={13} className="text-indigo-500" />
                                    {t?.user?.name || 'Admin'}
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                                    {t?.replies?.length ? `${t.replies.length} replies` : 'View thread'}
                                    <ChevronRight size={14} />
                                </span>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {/* Ticket Thread Modal */}
            <Modal
                open={Boolean(selectedTicket)}
                onClose={() => setSelectedTicket(null)}
                title={selectedTicket?.subject || 'Support Ticket'}
                subtitle={
                    selectedTicket
                        ? `${selectedTicket.priority} Priority • ${new Date(selectedTicket.createdAt).toLocaleString('en-GB')}`
                        : ''
                }
                size="lg"
            >
                {selectedTicket && (
                    <div className="space-y-5">
                        <div className="flex items-center gap-2">
                            <StatusBadge tone={selectedTicket.status === 'OPEN' ? 'warning' : 'success'}>
                                {selectedTicket.status}
                            </StatusBadge>
                        </div>

                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                            {selectedTicket.description}
                        </div>

                        <div className="space-y-3">
                            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                Replies ({selectedTicket.replies?.length || 0})
                            </h4>
                            {Array.isArray(selectedTicket.replies) && selectedTicket.replies.length > 0 ? (
                                selectedTicket.replies.map((rep) => (
                                    <div
                                        key={rep.id}
                                        className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20"
                                    >
                                        <div className="flex justify-between items-center mb-1.5 text-xs">
                                            <span className="font-bold text-indigo-700 dark:text-indigo-300">
                                                {rep.isAdmin ? 'Platform Support' : rep.user?.name || 'User'}
                                            </span>
                                            <span className="font-mono text-slate-400">
                                                {new Date(rep.createdAt).toLocaleString('en-GB')}
                                            </span>
                                        </div>
                                        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                                            {rep.message}
                                        </p>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
                                    Awaiting support response.
                                </p>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* New Ticket Modal */}
            <Modal
                open={showNewModal}
                onClose={() => setShowNewModal(false)}
                title="Open Support Ticket"
                subtitle="Describe your issue and priority level"
                size="md"
            >
                <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Subject
                        </label>
                        <input
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="e.g. Geofence boundary question"
                            required
                            className="proto-input"
                            autoComplete="off"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Priority
                        </label>
                        <select
                            value={priority}
                            onChange={(e) => setPriority(e.target.value)}
                            className="proto-input"
                        >
                            <option value="LOW">Low — General question</option>
                            <option value="NORMAL">Normal — Standard request</option>
                            <option value="HIGH">High — Urgent issue</option>
                            <option value="URGENT">Urgent — System blocker</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Description
                        </label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Describe the issue in detail..."
                            required
                            className="proto-input min-h-[120px] resize-none"
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="secondary" onClick={() => setShowNewModal(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            loading={sending}
                            disabled={!subject.trim() || !description.trim()}
                        >
                            Submit Ticket
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default CompanySupportView;
