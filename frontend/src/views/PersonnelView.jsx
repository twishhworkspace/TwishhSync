import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from '../api/axios';
import {
    Users,
    UserPlus,
    Search,
    MoreVertical,
    Edit2,
    Trash2,
    Shield,
    Briefcase,
    Calendar,
    Key,
    Smartphone,
    Upload,
    Power,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    X,
    RefreshCw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/Skeleton';
import ModernSelect from '../components/ModernSelect';
import { Button, Card, StatusBadge, Modal, ConfirmDialog, EmptyState } from '../components/ui';

const PersonnelView = ({ onNavigateToReport, globalSearch = '' }) => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN' || user?.role === 'SUPER_ADMIN';

    const [employees, setEmployees] = useState([]);
    const [sectors, setSectors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [localSearch, setLocalSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [todayFilter, setTodayFilter] = useState('ALL');
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [refreshing, setRefreshing] = useState(false);
    const [sortField, setSortField] = useState('name'); // name | sector | status
    const [sortDir, setSortDir] = useState('asc');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Quick-View Slide-Over Drawer
    const [quickViewEmp, setQuickViewEmp] = useState(null);

    const [showAddModal, setShowAddModal] = useState(false);
    const [editEmployee, setEditEmployee] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [activeMenu, setActiveMenu] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [resetPasswordEmployee, setResetPasswordEmployee] = useState(null);
    const [showBulkModal, setShowBulkModal] = useState(false);
    const [csvText, setCsvText] = useState('');
    const [bulkResult, setBulkResult] = useState(null);
    const [addSector, setAddSector] = useState('');
    const [addWeeklyOff, setAddWeeklyOff] = useState('Sunday');
    const [editSector, setEditSector] = useState('');
    const [editWeeklyOff, setEditWeeklyOff] = useState('');

    useEffect(() => {
        if (editEmployee) {
            setEditSector(editEmployee.sectorId || '');
            setEditWeeklyOff(editEmployee.weeklyOff || 'Sunday');
        }
    }, [editEmployee]);

    const fetchData = useCallback(async (manual = false) => {
        if (!isAdmin) return;
        if (manual) setRefreshing(true);
        try {
            const [empRes, secRes] = await Promise.all([
                axios.get('admin/employees'),
                axios.get('admin/sectors'),
            ]);
            const empList = Array.isArray(empRes.data) ? empRes.data : [];
            setEmployees(empList);
            setSectors(Array.isArray(secRes.data) ? secRes.data : []);
            if (manual) {
                showToast(`Live status refreshed for ${empList.length} employees.`, 'success');
            }
        } catch (err) {
            console.error('Personnel fetch error:', err);
            showToast(err.response?.data?.error || 'Unable to load employees.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAdmin, showToast]);

    useEffect(() => {
        fetchData();
        if (!isAdmin) return undefined;
        const interval = setInterval(() => fetchData(false), 30000);
        return () => clearInterval(interval);
    }, [fetchData, isAdmin]);

    const handleAddEmployee = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        const formData = new FormData(e.target);
        const payload = Object.fromEntries(formData);
        try {
            await axios.post('admin/employees', payload);
            showToast('Employee added successfully.', 'success');
            setShowAddModal(false);
            fetchData();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to add employee.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditEmployee = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        const formData = new FormData(e.target);
        const payload = Object.fromEntries(formData);
        try {
            await axios.put(`admin/employees/${editEmployee.id}`, payload);
            showToast('Employee updated.', 'success');
            setEditEmployee(null);
            fetchData();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to update employee.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteEmployee = async (id) => {
        try {
            await axios.delete(`admin/employees/${id}`);
            showToast('Employee deleted.', 'info');
            setConfirmDelete(null);
            if (quickViewEmp?.id === id) setQuickViewEmp(null);
            fetchData();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to delete employee.', 'error');
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await axios.post(`admin/employees/${resetPasswordEmployee.id}/reset-password`, {
                password: e.target.p.value,
            });
            showToast('Password reset successful.', 'success');
            setResetPasswordEmployee(null);
        } catch (err) {
            showToast(err.response?.data?.error || 'Password reset failed.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleToggleSort = (field) => {
        if (sortField === field) {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortField(field);
            setSortDir('asc');
        }
    };

    const parsedBulkPreview = useMemo(() => {
        const lines = csvText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
        if (lines.length === 0) return [];
        const startIdx = lines[0].toLowerCase().includes('email') ? 1 : 0;
        return lines
            .slice(startIdx)
            .map((line) => {
                const cols = line.split(',').map((c) => c.trim());
                return {
                    name: cols[0] || '',
                    email: cols[1] || '',
                    mobileNumber: cols[2] || '',
                    password: cols[3] || '',
                    sector: cols[4] || '',
                    weeklyOff: cols[5] || 'Sunday',
                };
            })
            .filter((r) => r.email || r.name);
    }, [csvText]);

    const effectiveQuery = (localSearch || globalSearch || '').toLowerCase().trim();

    const filteredEmployees = useMemo(() => {
        const base = employees.filter((emp) => {
            const matchesQuery =
                !effectiveQuery ||
                emp.name?.toLowerCase().includes(effectiveQuery) ||
                emp.email?.toLowerCase().includes(effectiveQuery) ||
                emp.mobileNumber?.toLowerCase().includes(effectiveQuery);
            if (!matchesQuery) return false;
            if (statusFilter === 'ACTIVE' && emp.isActive === false) return false;
            if (statusFilter === 'INACTIVE' && emp.isActive !== false) return false;
            if (statusFilter === 'UNBOUND' && emp.deviceBound) return false;
            if (todayFilter !== 'ALL' && emp.todayStatus !== todayFilter) return false;
            if (deptFilter !== 'ALL') {
                if (deptFilter === 'UNASSIGNED') {
                    if (emp.sectorId) return false;
                } else if (String(emp.sectorId) !== String(deptFilter)) {
                    return false;
                }
            }
            return true;
        });

        return [...base].sort((a, b) => {
            const statusKey = (emp) => `${emp.todayStatus || 'ABSENT'}-${emp.isActive === false ? 'z' : 'a'}`;
            let av = '';
            let bv = '';
            if (sortField === 'sector') {
                av = (a.sector?.name || 'zzz').toLowerCase();
                bv = (b.sector?.name || 'zzz').toLowerCase();
            } else if (sortField === 'status') {
                av = statusKey(a);
                bv = statusKey(b);
            } else {
                av = (a.name || '').toLowerCase();
                bv = (b.name || '').toLowerCase();
            }
            if (av < bv) return sortDir === 'asc' ? -1 : 1;
            if (av > bv) return sortDir === 'asc' ? 1 : -1;
            return 0;
        });
    }, [employees, effectiveQuery, statusFilter, todayFilter, deptFilter, sortField, sortDir]);

    const renderTodayStatusBadge = (emp) => {
        const s = emp.todayStatus || (emp.isActive === false ? 'INACTIVE' : 'ABSENT');
        const map = {
            PRESENT: { tone: 'success', label: 'Present' },
            LATE: { tone: 'warning', label: 'Late' },
            LEAVE: { tone: 'warning', label: 'On Leave' },
            WEEKLY_OFF: { tone: 'brand', label: 'Weekly Off' },
            HOLIDAY: { tone: 'success', label: 'Holiday' },
            ABSENT: { tone: 'danger', label: 'Absent' },
            INACTIVE: { tone: 'neutral', label: 'Inactive' },
        };
        const cfg = map[s] || map.ABSENT;
        const inTime = emp.todayCheckIn
            ? new Date(emp.todayCheckIn).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                  timeZone: 'Asia/Kolkata',
              })
            : null;
        return (
            <div className="inline-flex items-center gap-1.5 flex-wrap">
                <StatusBadge tone={cfg.tone} dot>
                    {cfg.label}
                </StatusBadge>
                {inTime && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {inTime}
                    </span>
                )}
            </div>
        );
    };

    const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const pagedEmployees = filteredEmployees.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    useEffect(() => {
        setPage(1);
    }, [effectiveQuery, statusFilter, todayFilter, deptFilter, pageSize]);

    if (!isAdmin) return <div className="p-16 text-center text-sm text-slate-500">Admin access required.</div>;

    return (
        <div className="max-w-7xl mx-auto flex flex-col gap-6 pb-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
                        Employees
                        <StatusBadge tone="brand">{employees.length} Total</StatusBadge>
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Click any employee to inspect their profile, bound device, and attendance shortcuts
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live Sync
                    </span>
                    <Button variant="secondary" onClick={() => fetchData(true)} title="Refresh live status">
                        <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Refresh
                    </Button>
                    <Button
                        variant="secondary"
                        onClick={() => {
                            setShowBulkModal(true);
                            setBulkResult(null);
                        }}
                    >
                        <Upload size={15} /> Bulk CSV
                    </Button>
                    <Button onClick={() => setShowAddModal(true)}>
                        <UserPlus size={15} /> Add Employee
                    </Button>
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit">
                        {[
                            { id: 'ALL', label: 'All' },
                            { id: 'ACTIVE', label: 'Active' },
                            { id: 'INACTIVE', label: 'Inactive' },
                            { id: 'UNBOUND', label: 'Unbound Device' },
                        ].map((f) => (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setStatusFilter(f.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    statusFilter === f.id
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>

                    <ModernSelect
                        value={todayFilter}
                        onChange={setTodayFilter}
                        options={[
                            { label: 'All Today Status', value: 'ALL' },
                            { label: 'Present', value: 'PRESENT' },
                            { label: 'Late', value: 'LATE' },
                            { label: 'Absent', value: 'ABSENT' },
                            { label: 'Weekly Off', value: 'WEEKLY_OFF' },
                            { label: 'On Leave', value: 'LEAVE' },
                            { label: 'Holiday', value: 'HOLIDAY' },
                        ]}
                    />

                    <ModernSelect
                        value={deptFilter}
                        onChange={setDeptFilter}
                        options={[
                            { label: 'All Departments', value: 'ALL' },
                            { label: 'Unassigned', value: 'UNASSIGNED' },
                            ...sectors.map((s) => ({ label: s.name, value: s.id })),
                        ]}
                    />
                </div>

                <div className="relative w-full lg:w-72">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                        type="text"
                        placeholder="Filter by name, email, or phone..."
                        value={localSearch}
                        onChange={(e) => setLocalSearch(e.target.value)}
                        className="proto-input pl-10"
                    />
                </div>
            </div>

            {/* Table / Cards */}
            <Card padded={false} className="overflow-visible">
                {loading ? (
                    <div className="p-6 space-y-3">
                        {Array(6)
                            .fill(0)
                            .map((_, i) => (
                                <Skeleton key={i} height={48} />
                            ))}
                    </div>
                ) : pagedEmployees.length === 0 ? (
                    <EmptyState
                        icon={Users}
                        title="No employees found"
                        description="Try adjusting your search or filters, or add a new employee."
                        actionLabel="Add Employee"
                        onAction={() => setShowAddModal(true)}
                    />
                ) : (
                    <>
                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        <th className="py-3.5 px-5">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('name')}
                                                className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                            >
                                                Employee <ArrowUpDown size={12} />
                                            </button>
                                        </th>
                                        <th className="py-3.5 px-4">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('sector')}
                                                className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                            >
                                                Department <ArrowUpDown size={12} />
                                            </button>
                                        </th>
                                        <th className="py-3.5 px-4">Today&apos;s Status</th>
                                        <th className="py-3.5 px-4">Employee ID</th>
                                        <th className="py-3.5 px-4">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleSort('status')}
                                                className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                            >
                                                Account & Device <ArrowUpDown size={12} />
                                            </button>
                                        </th>
                                        <th className="py-3.5 px-5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                                    {pagedEmployees.map((emp, index) => (
                                        <tr
                                            key={emp.id}
                                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                        >
                                            <td className="py-3.5 px-5">
                                                <button
                                                    type="button"
                                                    onClick={() => setQuickViewEmp(emp)}
                                                    className="flex items-center gap-3 text-left group cursor-pointer"
                                                >
                                                    <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-bold text-sm flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                                                        {emp.name?.charAt(0)?.toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <p className="font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                                            {emp.name}
                                                        </p>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                            {emp.email}
                                                            {emp.mobileNumber ? ` • ${emp.mobileNumber}` : ''}
                                                        </p>
                                                    </div>
                                                </button>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                                                    <Briefcase size={13} className="text-slate-400" />
                                                    {emp.sector?.name || 'Unassigned'}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                {renderTodayStatusBadge(emp)}
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                                                ID-{emp.id.slice(-6).toUpperCase()}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <StatusBadge
                                                        tone={
                                                            emp.isActive === false
                                                                ? 'neutral'
                                                                : emp.forgotCheckoutCount >= 3
                                                                ? 'danger'
                                                                : 'success'
                                                        }
                                                    >
                                                        {emp.isActive === false
                                                            ? 'Inactive'
                                                            : emp.forgotCheckoutCount >= 3
                                                            ? '3 Strikes'
                                                            : 'Active'}
                                                    </StatusBadge>
                                                    <StatusBadge tone={emp.deviceBound ? 'brand' : 'neutral'}>
                                                        {emp.deviceBound ? 'Device Bound' : 'Unbound'}
                                                    </StatusBadge>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-5 text-right relative">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveMenu(activeMenu === emp.id ? null : emp.id)}
                                                    className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                                                >
                                                    <MoreVertical size={17} />
                                                </button>

                                                {activeMenu === emp.id && (
                                                    <>
                                                        <div
                                                            className="fixed inset-0 z-40"
                                                            onClick={() => setActiveMenu(null)}
                                                        />
                                                        <div
                                                            className={`absolute right-5 ${
                                                                pagedEmployees.length > 3 &&
                                                                index >= pagedEmployees.length - 2
                                                                    ? 'bottom-full mb-1'
                                                                    : 'top-12'
                                                            } w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl shadow-xl z-50 py-1.5 text-left`}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    onNavigateToReport(emp.id);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Calendar size={14} className="text-indigo-500" /> View Attendance
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditEmployee(emp);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Edit2 size={14} className="text-indigo-500" /> Edit Details
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setResetPasswordEmployee(emp);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Key size={14} className="text-indigo-500" /> Reset Password
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={async () => {
                                                                    try {
                                                                        await axios.post(`admin/employees/${emp.id}/reset-strikes`);
                                                                        showToast('Strikes cleared.', 'success');
                                                                        fetchData();
                                                                        setActiveMenu(null);
                                                                    } catch {
                                                                        showToast('Strike reset failed.', 'error');
                                                                    }
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Shield size={14} /> Clear Strikes
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={async () => {
                                                                    try {
                                                                        await axios.post(`admin/employees/${emp.id}/reset-device`);
                                                                        showToast('Bound device reset.', 'success');
                                                                        fetchData();
                                                                        setActiveMenu(null);
                                                                    } catch (err) {
                                                                        showToast(
                                                                            err.response?.data?.error || 'Device reset failed.',
                                                                            'error'
                                                                        );
                                                                    }
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Smartphone size={14} /> Reset Device
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={async () => {
                                                                    try {
                                                                        await axios.post(`admin/employees/${emp.id}/toggle-active`);
                                                                        showToast(
                                                                            emp.isActive === false
                                                                                ? 'Employee reactivated.'
                                                                                : 'Employee deactivated.',
                                                                            'info'
                                                                        );
                                                                        fetchData();
                                                                        setActiveMenu(null);
                                                                    } catch (err) {
                                                                        showToast(
                                                                            err.response?.data?.error || 'Status update failed.',
                                                                            'error'
                                                                        );
                                                                    }
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Power size={14} /> {emp.isActive === false ? 'Reactivate' : 'Deactivate'}
                                                            </button>
                                                            <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setConfirmDelete(emp);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center gap-2.5 cursor-pointer"
                                                            >
                                                                <Trash2 size={14} /> Delete Employee
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.08]">
                            {pagedEmployees.map((emp) => (
                                <div key={emp.id} className="p-4 space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div
                                            className="flex items-center gap-3 min-w-0 cursor-pointer"
                                            onClick={() => setQuickViewEmp(emp)}
                                        >
                                            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center shrink-0">
                                                {emp.name?.charAt(0)?.toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                                    {emp.name}
                                                </p>
                                                <p className="text-xs text-slate-500 truncate">{emp.email}</p>
                                            </div>
                                        </div>
                                        <StatusBadge tone={emp.isActive === false ? 'neutral' : 'success'}>
                                            {emp.isActive === false ? 'Inactive' : 'Active'}
                                        </StatusBadge>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {renderTodayStatusBadge(emp)}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button size="sm" variant="secondary" onClick={() => setQuickViewEmp(emp)}>
                                            Profile
                                        </Button>
                                        <Button size="sm" variant="secondary" onClick={() => setEditEmployee(emp)}>
                                            Edit
                                        </Button>
                                        <Button size="sm" variant="secondary" onClick={() => onNavigateToReport(emp.id)}>
                                            Logs
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Pagination Bar */}
                        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                                Showing {(currentPage - 1) * pageSize + 1}–
                                {Math.min(currentPage * pageSize, filteredEmployees.length)} of {filteredEmployees.length}
                            </span>

                            <div className="flex items-center gap-3">
                                <select
                                    value={pageSize}
                                    onChange={(e) => setPageSize(Number(e.target.value))}
                                    className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
                                >
                                    {[10, 25, 50].map((n) => (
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
                )}
            </Card>

            {/* Employee Slide-Over Quick Card */}
            <AnimatePresence>
                {quickViewEmp && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setQuickViewEmp(null)}
                            className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-[1000]"
                        />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                            className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-white/10 z-[1001] flex flex-col shadow-2xl"
                        >
                            <div className="p-6 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-4">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg shrink-0">
                                        {quickViewEmp.name?.charAt(0)?.toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white truncate">
                                            {quickViewEmp.name}
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                            {quickViewEmp.email}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setQuickViewEmp(null)}
                                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 cursor-pointer"
                                >
                                    <X size={19} />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
                                <div className="flex flex-wrap gap-2">
                                    <StatusBadge tone={quickViewEmp.isActive === false ? 'neutral' : 'success'} dot>
                                        {quickViewEmp.isActive === false ? 'Inactive' : 'Active Account'}
                                    </StatusBadge>
                                    <StatusBadge tone={quickViewEmp.deviceBound ? 'brand' : 'neutral'}>
                                        {quickViewEmp.deviceBound ? 'Device Bound' : 'Unbound Device'}
                                    </StatusBadge>
                                    <StatusBadge tone={quickViewEmp.forgotCheckoutCount >= 3 ? 'danger' : 'neutral'}>
                                        {quickViewEmp.forgotCheckoutCount || 0}/3 Strikes
                                    </StatusBadge>
                                </div>

                                <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                                        <span className="text-slate-400 block">Department</span>
                                        <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
                                            {quickViewEmp.sector?.name || 'Unassigned'}
                                        </span>
                                    </div>
                                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                                        <span className="text-slate-400 block">Weekly Off</span>
                                        <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
                                            {quickViewEmp.weeklyOff || 'Sunday'}
                                        </span>
                                    </div>
                                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                                        <span className="text-slate-400 block">Mobile</span>
                                        <span className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 block">
                                            {quickViewEmp.mobileNumber || 'Not set'}
                                        </span>
                                    </div>
                                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                                        <span className="text-slate-400 block">Employee ID</span>
                                        <span className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 block">
                                            ID-{quickViewEmp.id.slice(-6).toUpperCase()}
                                        </span>
                                    </div>
                                </div>

                                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-white/10">
                                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                                        Actions
                                    </p>
                                    <Button
                                        className="w-full justify-start"
                                        onClick={() => {
                                            onNavigateToReport(quickViewEmp.id);
                                            setQuickViewEmp(null);
                                        }}
                                    >
                                        <Calendar size={15} /> Open Full Attendance Logs
                                    </Button>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <Button
                                            variant="secondary"
                                            onClick={() => {
                                                setEditEmployee(quickViewEmp);
                                                setQuickViewEmp(null);
                                            }}
                                        >
                                            <Edit2 size={14} /> Edit Details
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            onClick={() => {
                                                setResetPasswordEmployee(quickViewEmp);
                                                setQuickViewEmp(null);
                                            }}
                                        >
                                            <Key size={14} /> Reset Password
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            onClick={async () => {
                                                await axios.post(`admin/employees/${quickViewEmp.id}/reset-device`);
                                                showToast('Bound device reset.', 'success');
                                                fetchData();
                                                setQuickViewEmp(null);
                                            }}
                                        >
                                            <Smartphone size={14} /> Reset Device
                                        </Button>
                                        <Button
                                            variant="secondary"
                                            onClick={async () => {
                                                await axios.post(`admin/employees/${quickViewEmp.id}/reset-strikes`);
                                                showToast('Strikes cleared.', 'success');
                                                fetchData();
                                                setQuickViewEmp(null);
                                            }}
                                        >
                                            <Shield size={14} /> Clear Strikes
                                        </Button>
                                    </div>
                                    <Button
                                        variant="danger-soft"
                                        className="w-full"
                                        onClick={() => setConfirmDelete(quickViewEmp)}
                                    >
                                        <Trash2 size={15} /> Delete Employee
                                    </Button>
                                </div>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Add Employee Modal */}
            <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add Employee" size="md">
                <form onSubmit={handleAddEmployee} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Full Name
                            </label>
                            <input name="name" placeholder="Jane Doe" required autoComplete="off" className="proto-input" />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Email Address
                            </label>
                            <input
                                name="email"
                                type="email"
                                placeholder="jane@company.com"
                                required
                                autoComplete="off"
                                className="proto-input"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Mobile Number (Optional)
                            </label>
                            <input name="mobileNumber" placeholder="9876543210" autoComplete="off" className="proto-input" />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Temporary Password
                            </label>
                            <input name="password" type="password" required minLength={6} className="proto-input" />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Department
                            </label>
                            <ModernSelect
                                name="sectorId"
                                value={addSector}
                                onChange={setAddSector}
                                options={[
                                    { label: 'Unassigned', value: '' },
                                    ...sectors.map((s) => ({ label: s.name, value: s.id })),
                                ]}
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Weekly Off Day
                            </label>
                            <ModernSelect
                                name="weeklyOff"
                                value={addWeeklyOff}
                                onChange={setAddWeeklyOff}
                                options={[
                                    'Sunday',
                                    'Monday',
                                    'Tuesday',
                                    'Wednesday',
                                    'Thursday',
                                    'Friday',
                                    'Saturday',
                                ].map((d) => ({ label: d, value: d }))}
                            />
                        </div>
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Save Employee
                    </Button>
                </form>
            </Modal>

            {/* Edit Employee Modal */}
            <Modal open={Boolean(editEmployee)} onClose={() => setEditEmployee(null)} title="Update Employee" size="md">
                {editEmployee && (
                    <form onSubmit={handleEditEmployee} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Full Name
                                </label>
                                <input
                                    name="name"
                                    defaultValue={editEmployee.name}
                                    required
                                    autoComplete="off"
                                    className="proto-input"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Email Address
                                </label>
                                <input
                                    name="email"
                                    defaultValue={editEmployee.email}
                                    required
                                    autoComplete="off"
                                    className="proto-input"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Mobile Number
                            </label>
                            <input
                                name="mobileNumber"
                                defaultValue={editEmployee.mobileNumber || ''}
                                placeholder="9876543210"
                                autoComplete="off"
                                className="proto-input"
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Department
                                </label>
                                <ModernSelect
                                    name="sectorId"
                                    value={editSector}
                                    onChange={setEditSector}
                                    options={[
                                        { label: 'Unassigned', value: '' },
                                        ...sectors.map((s) => ({ label: s.name, value: s.id })),
                                    ]}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Weekly Off Day
                                </label>
                                <ModernSelect
                                    name="weeklyOff"
                                    value={editWeeklyOff}
                                    onChange={setEditWeeklyOff}
                                    options={[
                                        'Sunday',
                                        'Monday',
                                        'Tuesday',
                                        'Wednesday',
                                        'Thursday',
                                        'Friday',
                                        'Saturday',
                                    ].map((d) => ({ label: d, value: d }))}
                                />
                            </div>
                        </div>
                        <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                            Update Employee
                        </Button>
                    </form>
                )}
            </Modal>

            <ConfirmDialog
                open={Boolean(confirmDelete)}
                onClose={() => setConfirmDelete(null)}
                onConfirm={() => handleDeleteEmployee(confirmDelete.id)}
                title="Delete Employee?"
                message={`Permanently delete ${confirmDelete?.name}? This removes their profile and cannot be undone.`}
                confirmLabel="Delete Employee"
            />

            {/* Reset Password Modal */}
            <Modal
                open={Boolean(resetPasswordEmployee)}
                onClose={() => setResetPasswordEmployee(null)}
                title="Reset Employee Password"
                subtitle={resetPasswordEmployee?.name}
                size="sm"
            >
                <form onSubmit={handleResetPassword} className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            New Password
                        </label>
                        <input
                            name="p"
                            type="password"
                            required
                            placeholder="Minimum 6 characters"
                            minLength={6}
                            autoComplete="off"
                            className="proto-input"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                            Share this temporary password with the employee after saving.
                        </p>
                    </div>
                    <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
                        Update Password
                    </Button>
                </form>
            </Modal>

            {/* Bulk CSV Import Modal */}
            <Modal
                open={showBulkModal}
                onClose={() => setShowBulkModal(false)}
                title="Bulk CSV Employee Import"
                subtitle="Columns: name,email,mobileNumber,password,sector,weeklyOff"
                size="md"
            >
                <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                                const sample =
                                    'name,email,mobileNumber,password,sector,weeklyOff\nAarav Mehta,aarav@company.com,9876500001,Temp@123,Engineering,Sunday\nNeha Joshi,neha@company.com,9876500002,Temp@123,Field Operations,Saturday';
                                const blob = new Blob([sample], { type: 'text/csv' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = 'employees_template.csv';
                                a.click();
                                URL.revokeObjectURL(url);
                            }}
                        >
                            Download Sample CSV
                        </Button>
                        <label className="inline-flex items-center gap-2 px-3 h-8 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/25 text-xs font-semibold cursor-pointer">
                            Choose CSV File
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                className="hidden"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    const reader = new FileReader();
                                    reader.onload = () => setCsvText(String(reader.result || ''));
                                    reader.readAsText(file);
                                }}
                            />
                        </label>
                    </div>

                    <textarea
                        value={csvText}
                        onChange={(e) => setCsvText(e.target.value)}
                        placeholder="Paste CSV rows here..."
                        className="proto-input font-mono text-xs min-h-[150px]"
                    />

                    {parsedBulkPreview.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 text-xs">
                            <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                                Preview ({parsedBulkPreview.length} rows detected)
                            </p>
                            <div className="space-y-1 max-h-24 overflow-y-auto text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                                {parsedBulkPreview.slice(0, 4).map((r, i) => (
                                    <div key={i} className="truncate">
                                        {r.name} • {r.email} ({r.sector || 'Unassigned'})
                                    </div>
                                ))}
                                {parsedBulkPreview.length > 4 && (
                                    <div className="text-slate-400">+{parsedBulkPreview.length - 4} more rows</div>
                                )}
                            </div>
                        </div>
                    )}

                    {bulkResult && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs">
                            <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                                Created: {bulkResult.created} • Skipped: {bulkResult.skipped.length}
                            </p>
                            {bulkResult.skipped.slice(0, 4).map((s, idx) => (
                                <p key={idx} className="text-amber-700 dark:text-amber-300 mt-1">
                                    {s.email}: {s.reason}
                                </p>
                            ))}
                        </div>
                    )}

                    <Button
                        loading={isSubmitting}
                        disabled={parsedBulkPreview.length === 0}
                        className="w-full"
                        size="lg"
                        onClick={async () => {
                            if (parsedBulkPreview.length === 0) {
                                showToast('No employee rows detected in CSV.', 'error');
                                return;
                            }
                            setIsSubmitting(true);
                            try {
                                let totalCreated = 0;
                                const allSkipped = [];
                                for (let i = 0; i < parsedBulkPreview.length; i += 30) {
                                    const chunk = parsedBulkPreview.slice(i, i + 30);
                                    const res = await axios.post('admin/employees/bulk', { employees: chunk });
                                    totalCreated += res.data.created || 0;
                                    if (Array.isArray(res.data.skipped)) {
                                        allSkipped.push(...res.data.skipped);
                                    }
                                }
                                setBulkResult({ created: totalCreated, skipped: allSkipped });
                                showToast(`Bulk import complete: ${totalCreated} created.`, 'success');
                                fetchData();
                            } catch (err) {
                                showToast(err.response?.data?.error || 'Bulk import failed.', 'error');
                            } finally {
                                setIsSubmitting(false);
                            }
                        }}
                    >
                        Import {parsedBulkPreview.length > 0 ? `${parsedBulkPreview.length} Employees` : 'Employees'}
                    </Button>
                </div>
            </Modal>
        </div>
    );
};

export default PersonnelView;
