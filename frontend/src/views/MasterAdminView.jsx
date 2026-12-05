import React, { useState, useEffect } from 'react';
import axios from '../api/axios';
import {
    Globe,
    Building,
    Users,
    Activity,
    ShieldAlert,
    MessageSquare,
    Radio,
    Lock,
    Trash2,
    Edit3,
    Unlock,
    Database,
    ShieldCheck,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import Skeleton from '../components/Skeleton';
import { Button, Card, StatCard, StatusBadge, Modal, ConfirmDialog } from '../components/ui';

const MasterAdminView = ({ currentView, setGlobalView }) => {
    const [stats, setStats] = useState(null);
    const [companies, setCompanies] = useState([]);
    const [tickets, setTickets] = useState([]);
    const [broadcasts, setBroadcasts] = useState([]);
    const [loading, setLoading] = useState(true);

    const [editingCompany, setEditingCompany] = useState(null);
    const [deletingCompany, setDeletingCompany] = useState(null);
    const [broadcastForm, setBroadcastForm] = useState({ type: 'INFO', message: '' });
    const [isSaving, setIsSaving] = useState(false);

    const [overrideCompany, setOverrideCompany] = useState(null);
    const [newPass, setNewPass] = useState('');
    const [confirmArchive, setConfirmArchive] = useState(false);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [replyText, setReplyText] = useState('');

    const { showToast } = useToast();
    const { user, setSession } = useAuth();

    const [profileForm, setProfileForm] = useState({
        name: user?.name || '',
        email: user?.email || '',
        password: '',
    });

    const viewMap = {
        'master-dashboard': 'dashboard',
        'master-companies': 'companies',
        'support-hub': 'tickets',
        broadcasts: 'broadcasts',
        'master-profile': 'profile',
    };

    const activeView = viewMap[currentView] || 'dashboard';

    const fetchData = async () => {
        setLoading(true);
        try {
            const [statsRes, compRes, ticketRes, broadcastRes] = await Promise.allSettled([
                axios.get('super-admin/stats'),
                axios.get('super-admin/companies'),
                axios.get('super-admin/tickets'),
                axios.get('super-admin/broadcasts'),
            ]);

            if (statsRes.status === 'fulfilled') setStats(statsRes.value.data);
            if (compRes.status === 'fulfilled') setCompanies(Array.isArray(compRes.value.data) ? compRes.value.data : []);
            if (ticketRes.status === 'fulfilled') setTickets(Array.isArray(ticketRes.value.data) ? ticketRes.value.data : []);
            if (broadcastRes.status === 'fulfilled')
                setBroadcasts(Array.isArray(broadcastRes.value.data) ? broadcastRes.value.data : []);
        } catch (err) {
            console.error('Master control sync failure:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [currentView]);

    const handleToggleStatus = async (id) => {
        try {
            await axios.post(`super-admin/companies/${id}/toggle`);
            showToast('Company status updated.', 'success');
            fetchData();
        } catch {
            showToast('Failed to update status.', 'error');
        }
    };

    const handleDelete = async (id) => {
        try {
            setIsSaving(true);
            await axios.delete(`super-admin/companies/${id}`);
            showToast('Company deleted permanently.', 'success');
            setDeletingCompany(null);
            fetchData();
        } catch {
            showToast('Delete failed.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpdate = async (e) => {
        e.preventDefault();
        try {
            setIsSaving(true);
            await axios.put(`super-admin/companies/${editingCompany.id}`, {
                name: editingCompany.name,
            });
            showToast('Company updated.', 'success');
            setEditingCompany(null);
            fetchData();
        } catch {
            showToast('Update failed.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleCreateBroadcast = async (e) => {
        e.preventDefault();
        try {
            setIsSaving(true);
            await axios.post('super-admin/broadcasts', broadcastForm);
            showToast('System broadcast created.', 'success');
            setBroadcastForm({ type: 'INFO', message: '' });
            fetchData();
        } catch {
            showToast('Failed to send broadcast.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleBroadcast = async (id) => {
        try {
            await axios.post(`super-admin/broadcasts/${id}/toggle`);
            fetchData();
        } catch {
            showToast('Failed to toggle broadcast.', 'error');
        }
    };

    const handlePasswordOverride = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await axios.post(`super-admin/companies/${overrideCompany.id}/reset-password`, {
                newPassword: newPass,
            });
            showToast('Admin password overridden.', 'success');
            setOverrideCompany(null);
            setNewPass('');
        } catch {
            showToast('Password override failed.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleArchival = async () => {
        setIsSaving(true);
        try {
            const r = await axios.post('super-admin/maintenance/archive');
            showToast(r.data.message, 'success');
            setConfirmArchive(false);
            fetchData();
        } catch (err) {
            showToast(err.response?.data?.error || 'Archival failed.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleReply = async (e) => {
        e.preventDefault();
        if (!replyText.trim()) return;
        setIsSaving(true);
        try {
            await axios.post(`super-admin/tickets/${selectedTicket.id}/reply`, { message: replyText });
            showToast('Reply sent.', 'success');
            setReplyText('');
            const r = await axios.get('super-admin/tickets');
            setTickets(r.data);
            setSelectedTicket(r.data.find((t) => t.id === selectedTicket.id));
        } catch {
            showToast('Reply failed.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpdateMasterProfile = async (e) => {
        e.preventDefault();
        try {
            setIsSaving(true);
            const r = await axios.put('auth/profile', {
                name: profileForm.name,
                email: profileForm.email,
                password: profileForm.password || undefined,
            });
            setSession(r.data);
            showToast('Master profile updated.', 'success');
            setProfileForm((prev) => ({ ...prev, password: '' }));
        } catch {
            showToast('Profile update failed.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
            {/* Master Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3">
                        <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                            Master Control
                        </h2>
                        <StatusBadge tone="danger">Super Admin</StatusBadge>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Platform-wide tenant management, support operations, and system maintenance
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl">
                        {[
                            { id: 'master-dashboard', icon: Globe, label: 'Overview' },
                            { id: 'master-companies', icon: Building, label: 'Companies' },
                            { id: 'support-hub', icon: MessageSquare, label: 'Tickets' },
                            { id: 'broadcasts', icon: Radio, label: 'Alerts' },
                        ].map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setGlobalView(item.id)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                                    currentView === item.id
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                <item.icon size={14} /> {item.label}
                            </button>
                        ))}
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setConfirmArchive(true)}>
                        <Database size={14} /> Archive (&gt;1 Yr)
                    </Button>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {Array(4)
                        .fill(0)
                        .map((_, i) => (
                            <Card key={i} className="space-y-3">
                                <Skeleton width="55%" height={14} />
                                <Skeleton width="40%" height={28} />
                            </Card>
                        ))}
                </div>
            ) : (
                <div className="space-y-6">
                    {activeView === 'dashboard' && (
                        <>
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                <StatCard icon={Building} label="Companies" value={stats?.companies || 0} tone="brand" />
                                <StatCard icon={Users} label="Total Staff" value={stats?.users || 0} tone="brand" />
                                <StatCard
                                    icon={Activity}
                                    label="Active Sessions"
                                    value={stats?.activeSessions || 0}
                                    tone="success"
                                />
                                <StatCard
                                    icon={ShieldAlert}
                                    label="System Alerts"
                                    value={stats?.systemAlerts || 0}
                                    tone="warning"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <Card>
                                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2 mb-4">
                                        <Activity size={17} className="text-emerald-600 dark:text-emerald-400" />
                                        Platform Health
                                    </h3>
                                    <div className="flex justify-between items-center text-sm mb-2">
                                        <span className="text-slate-600 dark:text-slate-400">API & Database Uptime</span>
                                        <span className="font-bold text-emerald-600 dark:text-emerald-400">99.99%</span>
                                    </div>
                                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                                        <div className="bg-emerald-500 h-full w-[99%]" />
                                    </div>
                                </Card>

                                <Card>
                                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2 mb-4">
                                        <Globe size={17} className="text-indigo-600 dark:text-indigo-400" />
                                        Active Check-In Density
                                    </h3>
                                    <p className="text-sm text-slate-600 dark:text-slate-300">
                                        {stats?.heatmap?.length || 0} active check-in coordinates recorded across tenant workspaces.
                                    </p>
                                </Card>
                            </div>
                        </>
                    )}

                    {activeView === 'companies' && (
                        <Card padded={false} className="overflow-hidden">
                            {/* Mobile Card List */}
                            <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
                                {companies.map((company) => (
                                    <div key={company.id} className="p-4 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                                    {company.name}
                                                </p>
                                                <p className="text-[11px] font-mono text-slate-400 truncate">
                                                    {company.id}
                                                </p>
                                            </div>
                                            <StatusBadge tone={company.status === 'ACTIVE' ? 'success' : 'danger'}>
                                                {company.status}
                                            </StatusBadge>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                                            <div className="min-w-0">
                                                <p className="font-medium text-slate-700 dark:text-slate-300 truncate">
                                                    {company.admin?.name || 'Admin'}
                                                </p>
                                                <p className="truncate">{company.admin?.email}</p>
                                            </div>
                                            <StatusBadge tone="brand">{company.employeeCount || 0} Staff</StatusBadge>
                                        </div>
                                        <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                                            <button
                                                type="button"
                                                onClick={() => setOverrideCompany(company)}
                                                className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 cursor-pointer"
                                                title="Reset Admin Password"
                                                aria-label="Reset Admin Password"
                                            >
                                                <Lock size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingCompany(company)}
                                                className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                                                title="Edit Company"
                                                aria-label="Edit Company"
                                            >
                                                <Edit3 size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleStatus(company.id)}
                                                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                                                title={company.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                                                aria-label={company.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                                            >
                                                {company.status === 'ACTIVE' ? <ShieldAlert size={15} /> : <Unlock size={15} />}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeletingCompany(company)}
                                                className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                                                title="Delete Company"
                                                aria-label="Delete Company"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                            <th className="py-3.5 px-5">Company</th>
                                            <th className="py-3.5 px-4">Primary Admin</th>
                                            <th className="py-3.5 px-4">Staff</th>
                                            <th className="py-3.5 px-4">Status</th>
                                            <th className="py-3.5 px-5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                                        {companies.map((company) => (
                                            <tr
                                                key={company.id}
                                                className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                            >
                                                <td className="py-3.5 px-5">
                                                    <p className="font-semibold text-slate-900 dark:text-white">
                                                        {company.name}
                                                    </p>
                                                    <p className="text-xs font-mono text-slate-400">{company.id}</p>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <p className="font-medium text-slate-800 dark:text-slate-200">
                                                        {company.admin?.name || 'Admin'}
                                                    </p>
                                                    <p className="text-xs text-slate-500">{company.admin?.email}</p>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <StatusBadge tone="brand">{company.employeeCount || 0} Staff</StatusBadge>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <StatusBadge tone={company.status === 'ACTIVE' ? 'success' : 'danger'}>
                                                        {company.status}
                                                    </StatusBadge>
                                                </td>
                                                <td className="py-3.5 px-5 text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => setOverrideCompany(company)}
                                                            className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 cursor-pointer"
                                                            title="Reset Admin Password"
                                                        >
                                                            <Lock size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingCompany(company)}
                                                            className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                                                            title="Edit Company"
                                                        >
                                                            <Edit3 size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleToggleStatus(company.id)}
                                                            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                                                            title={company.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                                                        >
                                                            {company.status === 'ACTIVE' ? (
                                                                <ShieldAlert size={15} />
                                                            ) : (
                                                                <Unlock size={15} />
                                                            )}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeletingCompany(company)}
                                                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                                                            title="Delete Company"
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    {activeView === 'tickets' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {tickets.map((ticket) => (
                                <Card
                                    key={ticket.id}
                                    onClick={() => setSelectedTicket(ticket)}
                                    className="flex flex-col justify-between gap-4"
                                >
                                    <div>
                                        <div className="flex justify-between items-center mb-3">
                                            <StatusBadge tone={ticket.priority === 'HIGH' ? 'danger' : 'info'}>
                                                {ticket.priority}
                                            </StatusBadge>
                                            <span className="text-xs font-mono text-slate-400">
                                                {new Date(ticket.createdAt).toLocaleDateString('en-GB')}
                                            </span>
                                        </div>
                                        <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">
                                            {ticket.subject}
                                        </h4>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                            {ticket.description}
                                        </p>
                                    </div>
                                    <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex justify-between items-center text-xs">
                                        <span className="font-medium text-slate-600 dark:text-slate-300">
                                            {ticket.company?.name || 'Unknown'}
                                        </span>
                                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                            View & Reply
                                        </span>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    )}

                    {activeView === 'broadcasts' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <Card>
                                <h3 className="text-base font-bold font-display text-slate-900 dark:text-white mb-4">
                                    Send System Broadcast
                                </h3>
                                <form onSubmit={handleCreateBroadcast} className="space-y-4">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                            Severity
                                        </label>
                                        <div className="flex gap-2">
                                            {['INFO', 'WARNING', 'CRITICAL'].map((type) => (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    onClick={() => setBroadcastForm({ ...broadcastForm, type })}
                                                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                                        broadcastForm.type === type
                                                            ? 'bg-indigo-600 border-indigo-500 text-white'
                                                            : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-white/10 dark:text-slate-300'
                                                    }`}
                                                >
                                                    {type}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                            Message
                                        </label>
                                        <textarea
                                            value={broadcastForm.message}
                                            onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                                            className="proto-input min-h-[120px] resize-none"
                                            placeholder="Write a system-wide announcement..."
                                            required
                                        />
                                    </div>
                                    <Button type="submit" loading={isSaving} className="w-full" size="lg">
                                        Publish Broadcast
                                    </Button>
                                </form>
                            </Card>

                            <div className="space-y-3 max-h-[540px] overflow-y-auto custom-scrollbar">
                                {broadcasts.map((b) => (
                                    <Card
                                        key={b.id}
                                        className={`border-l-4 ${!b.active ? 'opacity-55' : ''} ${
                                            b.type === 'CRITICAL'
                                                ? 'border-l-rose-500'
                                                : b.type === 'WARNING'
                                                ? 'border-l-amber-500'
                                                : 'border-l-indigo-500'
                                        }`}
                                    >
                                        <div className="flex justify-between items-center gap-2 mb-2 text-xs">
                                            <span className="font-mono text-slate-400">
                                                {new Date(b.createdAt).toLocaleString()}
                                            </span>
                                            <Button
                                                size="sm"
                                                variant={b.active ? 'danger-soft' : 'success'}
                                                onClick={() => handleToggleBroadcast(b.id)}
                                            >
                                                {b.active ? 'Disable' : 'Activate'}
                                            </Button>
                                        </div>
                                        <p className="text-sm text-slate-700 dark:text-slate-200">{b.message}</p>
                                    </Card>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeView === 'profile' && (
                        <Card className="max-w-3xl mx-auto">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                    <ShieldCheck size={20} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                                        Master Admin Profile
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Update super-admin identity and credentials
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={handleUpdateMasterProfile} className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                            Full Name
                                        </label>
                                        <input
                                            type="text"
                                            value={profileForm.name}
                                            onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                                            className="proto-input"
                                            autoComplete="off"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                            Email Address
                                        </label>
                                        <input
                                            type="email"
                                            value={profileForm.email}
                                            onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                                            className="proto-input"
                                            autoComplete="off"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                        New Password (Optional)
                                    </label>
                                    <input
                                        type="password"
                                        value={profileForm.password}
                                        onChange={(e) => setProfileForm({ ...profileForm, password: e.target.value })}
                                        className="proto-input"
                                        placeholder="Leave blank to keep current password"
                                        autoComplete="off"
                                    />
                                </div>

                                <div className="flex justify-end pt-2">
                                    <Button type="submit" loading={isSaving}>
                                        Save Profile
                                    </Button>
                                </div>
                            </form>
                        </Card>
                    )}
                </div>
            )}

            {/* Modals */}
            <Modal
                open={Boolean(editingCompany)}
                onClose={() => setEditingCompany(null)}
                title="Edit Company"
                subtitle={editingCompany?.id}
                size="sm"
            >
                {editingCompany && (
                    <form onSubmit={handleUpdate} className="space-y-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Company Name
                            </label>
                            <input
                                type="text"
                                value={editingCompany.name}
                                onChange={(e) => setEditingCompany({ ...editingCompany, name: e.target.value })}
                                className="proto-input"
                                required
                                autoComplete="off"
                            />
                        </div>
                        <Button type="submit" loading={isSaving} className="w-full" size="lg">
                            Save Company
                        </Button>
                    </form>
                )}
            </Modal>

            <ConfirmDialog
                open={Boolean(deletingCompany)}
                onClose={() => setDeletingCompany(null)}
                onConfirm={() => handleDelete(deletingCompany.id)}
                loading={isSaving}
                title="Delete Company?"
                message={`Permanently delete ${deletingCompany?.name} and all associated employees and attendance records?`}
                confirmLabel="Delete Permanently"
            />

            <Modal
                open={Boolean(overrideCompany)}
                onClose={() => setOverrideCompany(null)}
                title="Reset Admin Password"
                subtitle={overrideCompany ? `${overrideCompany.name} (${overrideCompany.adminEmail})` : ''}
                size="sm"
            >
                <form onSubmit={handlePasswordOverride} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            New Password
                        </label>
                        <input
                            type="password"
                            value={newPass}
                            onChange={(e) => setNewPass(e.target.value)}
                            className="proto-input"
                            required
                            minLength={6}
                            autoComplete="off"
                        />
                    </div>
                    <Button type="submit" loading={isSaving} className="w-full" size="lg">
                        Update Admin Password
                    </Button>
                </form>
            </Modal>

            <Modal
                open={Boolean(selectedTicket)}
                onClose={() => setSelectedTicket(null)}
                title={selectedTicket?.subject || 'Ticket Details'}
                subtitle={selectedTicket?.company?.name}
                size="lg"
            >
                {selectedTicket && (
                    <div className="space-y-5">
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 text-sm text-slate-700 dark:text-slate-200">
                            {selectedTicket.description}
                        </div>

                        <div className="space-y-3 max-h-60 overflow-y-auto custom-scrollbar">
                            {selectedTicket.replies?.map((reply, i) => (
                                <div
                                    key={i}
                                    className={`p-3.5 rounded-xl border text-sm ${
                                        reply.isAdmin
                                            ? 'bg-indigo-50/70 border-indigo-200 dark:bg-indigo-500/10 dark:border-indigo-500/20 ml-6'
                                            : 'bg-slate-50 border-slate-200 dark:bg-slate-800/60 dark:border-white/10 mr-6'
                                    }`}
                                >
                                    <p className="text-slate-800 dark:text-slate-100">{reply.message}</p>
                                    <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1.5">
                                        <span>{reply.isAdmin ? 'Platform Support' : selectedTicket.user?.name}</span>
                                        <span>{new Date(reply.createdAt).toLocaleTimeString()}</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <form onSubmit={handleReply} className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-3">
                            <textarea
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write your response..."
                                className="proto-input min-h-[90px] resize-none"
                                required
                            />
                            <Button type="submit" loading={isSaving} className="w-full">
                                Send Reply
                            </Button>
                        </form>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                open={confirmArchive}
                onClose={() => setConfirmArchive(false)}
                onConfirm={handleArchival}
                loading={isSaving}
                variant="primary"
                title="Run Deep Archival?"
                message="Attendance records older than 1 year will be safely moved to archive storage."
                confirmLabel="Run Archival"
            />
        </div>
    );
};

export default MasterAdminView;
