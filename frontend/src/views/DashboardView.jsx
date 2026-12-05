import React, { useEffect, useCallback, useState } from 'react';
import axios from '../api/axios';
import {
    RefreshCw,
    Activity,
    Users,
    TrendingUp,
    BarChart2,
    Clock,
    Calendar,
    X,
    Search,
    User,
    AlertTriangle,
    Check,
    ArrowRight,
    UserPlus,
    MapPin,
    FileSpreadsheet,
    Radio,
    ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Skeleton from '../components/Skeleton';
import { motion, AnimatePresence } from 'framer-motion';
import { Button, Card, StatCard, StatusBadge, EmptyState } from '../components/ui';

const DashboardView = ({ onNavigate, onPendingCountChange }) => {
    const [stats, setStats] = useState(null);
    const [analytics, setAnalytics] = useState(null);
    const [pendingItems, setPendingItems] = useState([]);
    const [officeCount, setOfficeCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [graphType, setGraphType] = useState('bar'); // 'bar' | 'pulse'
    const [activeDayIdx, setActiveDayIdx] = useState(null);
    const [processingId, setProcessingId] = useState(null);

    // Drawer States
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [drawerStatus, setDrawerStatus] = useState('');
    const [drawerEmployees, setDrawerEmployees] = useState([]);
    const [drawerLoading, setDrawerLoading] = useState(false);
    const [drawerSearch, setDrawerSearch] = useState('');

    const { user } = useAuth();
    const { showToast } = useToast();
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN' || user?.role === 'SUPER_ADMIN';

    const fetchData = useCallback(async () => {
        setRefreshing(true);
        try {
            const [summaryRes, analyticsRes, outRes, leaveRes, regRes, officeRes] = await Promise.allSettled([
                axios.get('admin/summary'),
                axios.get('admin/analytics'),
                axios.get('admin/requests/out-location?status=PENDING'),
                axios.get('admin/requests/leave?status=PENDING'),
                axios.get('admin/requests/regularization?status=PENDING'),
                axios.get('admin/offices'),
            ]);

            if (summaryRes.status === 'fulfilled') setStats(summaryRes.value.data);
            if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value.data);
            if (officeRes.status === 'fulfilled' && Array.isArray(officeRes.value.data)) {
                setOfficeCount(officeRes.value.data.length);
            }

            const combined = [];
            if (outRes.status === 'fulfilled' && Array.isArray(outRes.value.data)) {
                outRes.value.data.forEach((r) => combined.push({ ...r, kind: 'OUT-LOCATION', label: 'Out-of-Office' }));
            }
            if (leaveRes.status === 'fulfilled' && Array.isArray(leaveRes.value.data)) {
                leaveRes.value.data.forEach((r) => combined.push({ ...r, kind: 'LEAVE', label: 'Leave' }));
            }
            if (regRes.status === 'fulfilled' && Array.isArray(regRes.value.data)) {
                regRes.value.data.forEach((r) =>
                    combined.push({ ...r, kind: 'REGULARIZATION', label: 'Regularization' })
                );
            }
            combined.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            setPendingItems(combined);
            onPendingCountChange?.(combined.length);

            if (summaryRes.status === 'rejected' && analyticsRes.status === 'rejected') {
                showToast('Unable to refresh dashboard data', 'error');
            }
        } catch (err) {
            console.error('Dashboard fetch error:', err);
            showToast('Unable to refresh dashboard data', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [showToast, onPendingCountChange]);

    const handleQuickApproval = async (item, action) => {
        setProcessingId(item.id);
        try {
            const endpoint =
                item.kind === 'OUT-LOCATION'
                    ? `admin/requests/out-location/${item.id}/process`
                    : item.kind === 'REGULARIZATION'
                    ? `admin/requests/regularization/${item.id}/process`
                    : `admin/requests/leave/${item.id}/process`;
            await axios.post(endpoint, { action });
            showToast(`Request ${action === 'APPROVE' ? 'approved' : 'rejected'}.`, 'success');
            fetchData();
        } catch (err) {
            showToast(err.response?.data?.error || 'Unable to process request.', 'error');
        } finally {
            setProcessingId(null);
        }
    };

    const fetchStatusEmployees = async (status) => {
        setDrawerLoading(true);
        setDrawerStatus(status);
        setDrawerOpen(true);
        setDrawerSearch('');
        try {
            const res = await axios.get(`admin/status-employees/${status}`);
            setDrawerEmployees(Array.isArray(res.data) ? res.data : []);
        } catch {
            showToast('Failed to fetch employee breakdown', 'error');
            setDrawerOpen(false);
        } finally {
            setDrawerLoading(false);
        }
    };

    useEffect(() => {
        if (isAdmin) {
            fetchData();
            const interval = setInterval(fetchData, 30000);
            return () => clearInterval(interval);
        }
    }, [fetchData, isAdmin]);

    if (!isAdmin) {
        return <div className="p-16 text-center text-sm text-slate-500">Admin access required.</div>;
    }

    const chartData = analytics?.chartData || [];
    const maxVal = Math.max(
        stats?.totalEmployees || 0,
        ...chartData.map((d) => Math.max(d.Present || 0, d.Absent || 0, d.Leave || 0)),
        1
    );
    const midVal = Math.round(maxVal / 2);

    const getSmoothPath = (field) => {
        if (chartData.length < 2) return '';
        const stepX = 600 / Math.max(chartData.length - 1, 1);
        const points = chartData.map((d, i) => ({
            x: i * stepX,
            y: 180 - ((d[field] || 0) / maxVal) * 150,
        }));

        let d = `M ${points[0].x} ${points[0].y}`;
        for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const midX = (p0.x + p1.x) / 2;
            d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
        }
        return d;
    };

    const inspectedDay =
        activeDayIdx !== null && chartData[activeDayIdx]
            ? chartData[activeDayIdx]
            : chartData[chartData.length - 1] || null;

    const pieData = analytics?.pieData || [];
    const presentPct = pieData.find((p) => p.name === 'Present')?.value ?? 0;
    const leavePct = pieData.find((p) => p.name === 'Leave')?.value ?? 0;
    const absentPct = pieData.find((p) => p.name === 'Absent')?.value ?? 0;

    // Donut arc lengths (radius = 44, circumference ≈ 276.46)
    const R = 44;
    const C = 2 * Math.PI * R;
    const presentDash = (presentPct / 100) * C;
    const leaveDash = (leavePct / 100) * C;
    const absentDash = (absentPct / 100) * C;

    const filteredDrawerEmployees = drawerEmployees.filter(
        (e) =>
            e.name?.toLowerCase().includes(drawerSearch.toLowerCase()) ||
            e.sector?.toLowerCase().includes(drawerSearch.toLowerCase())
    );

    return (
        <div className="max-w-7xl mx-auto flex flex-col gap-6 pb-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Workforce Overview
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Live attendance metrics across your organization ({stats?.totalEmployees ?? '--'} total employees)
                    </p>
                </div>
                <div className="flex items-center gap-2.5">
                    <StatusBadge tone="success" dot>
                        Live Sync
                    </StatusBadge>
                    <Button variant="secondary" size="sm" onClick={fetchData}>
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* 4 KPI Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    label="Present Today"
                    value={loading ? '--' : stats?.presentToday ?? 0}
                    hint="Tap to inspect list"
                    icon={Users}
                    tone="success"
                    onClick={() => fetchStatusEmployees('Present')}
                />
                <StatCard
                    label="On Leave"
                    value={loading ? '--' : stats?.onLeaveToday ?? 0}
                    hint="Approved leaves today"
                    icon={Calendar}
                    tone="warning"
                    onClick={() => fetchStatusEmployees('Leave')}
                />
                <StatCard
                    label="Late Arrivals"
                    value={loading ? '--' : stats?.lateToday ?? 0}
                    hint="Checked in past grace window"
                    icon={Clock}
                    tone="brand"
                    onClick={() => fetchStatusEmployees('Late')}
                />
                <StatCard
                    label="Absent Today"
                    value={loading ? '--' : stats?.absentToday ?? 0}
                    hint="Tap to inspect list"
                    icon={AlertTriangle}
                    tone="danger"
                    onClick={() => fetchStatusEmployees('Absent')}
                />
            </div>

            {/* Chart & Distribution Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* 7-Day Attendance Trend with Y-Axis Scale */}
                <Card className="lg:col-span-8 flex flex-col">
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                        <div>
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                                Attendance Trend
                            </h3>
                            <div className="flex flex-wrap items-center gap-4 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                                    Present
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                    Leave
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                                    Absent
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                            <button
                                type="button"
                                onClick={() => setGraphType('bar')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    graphType === 'bar'
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                <BarChart2 size={14} /> Bars
                            </button>
                            <button
                                type="button"
                                onClick={() => setGraphType('pulse')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    graphType === 'pulse'
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                <TrendingUp size={14} /> Line
                            </button>
                        </div>
                    </div>

                    {inspectedDay && !loading && (
                        <div className="mb-4 px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <span className="font-bold text-slate-900 dark:text-white">{inspectedDay.name}</span>
                            <div className="flex items-center gap-4 font-semibold tabular-nums">
                                <span className="text-indigo-600 dark:text-indigo-400">
                                    Present: {inspectedDay.Present}
                                </span>
                                <span className="text-amber-600 dark:text-amber-400">
                                    Leave: {inspectedDay.Leave}
                                </span>
                                <span className="text-rose-600 dark:text-rose-400">
                                    Absent: {inspectedDay.Absent}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Chart + Y Axis */}
                    <div className="flex-1 min-h-[230px] flex gap-3 items-stretch">
                        <div className="flex flex-col justify-between pb-8 pt-2 text-[11px] font-mono text-slate-400 dark:text-slate-500 select-none text-right w-7 shrink-0">
                            <span>{maxVal}</span>
                            <span>{midVal}</span>
                            <span>0</span>
                        </div>

                        <div className="flex-1 flex flex-col justify-between relative">
                            {loading ? (
                                <Skeleton width="100%" height={200} />
                            ) : chartData.length === 0 ? (
                                <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
                                    No attendance trend data available yet.
                                </div>
                            ) : graphType === 'bar' ? (
                                <div className="flex-1 flex flex-col justify-between relative">
                                    {/* Background Horizontal Gridlines */}
                                    <div className="absolute inset-x-0 top-2 bottom-8 flex flex-col justify-between pointer-events-none">
                                        <div className="border-t border-dashed border-slate-200/80 dark:border-white/[0.06]" />
                                        <div className="border-t border-dashed border-slate-200/80 dark:border-white/[0.06]" />
                                        <div className="border-t border-slate-200 dark:border-white/10" />
                                    </div>

                                    <div className="relative z-10 flex-1 flex items-end justify-between gap-1.5 sm:gap-3 pt-2">
                                        {chartData.map((d, i) => {
                                            const pPct = Math.round(((d.Present || 0) / maxVal) * 100);
                                            const lPct = Math.round(((d.Leave || 0) / maxVal) * 100);
                                            const aPct = Math.round(((d.Absent || 0) / maxVal) * 100);
                                            const isSelected = activeDayIdx === i;
                                            return (
                                                <button
                                                    key={i}
                                                    type="button"
                                                    onMouseEnter={() => setActiveDayIdx(i)}
                                                    onClick={() => setActiveDayIdx(i)}
                                                    className={`flex-1 flex flex-col items-center gap-2 px-0.5 sm:px-1 pt-2 pb-1 rounded-xl transition-colors cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-indigo-50/70 dark:bg-indigo-500/10'
                                                            : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                                                    }`}
                                                >
                                                    <div className="w-full h-36 flex items-end justify-center gap-0.5 sm:gap-1.5">
                                                        <div
                                                            className="w-1.5 sm:w-3.5 rounded-t-md bg-indigo-600 dark:bg-indigo-500 transition-all duration-500"
                                                            style={{ height: `${Math.max(pPct, d.Present ? 6 : 2)}%` }}
                                                        />
                                                        <div
                                                            className="w-1.5 sm:w-3.5 rounded-t-md bg-amber-500 transition-all duration-500"
                                                            style={{ height: `${Math.max(lPct, d.Leave ? 6 : 2)}%` }}
                                                        />
                                                        <div
                                                            className="w-1.5 sm:w-3.5 rounded-t-md bg-rose-500/85 transition-all duration-500"
                                                            style={{ height: `${Math.max(aPct, d.Absent ? 6 : 2)}%` }}
                                                        />
                                                    </div>
                                                    <span
                                                        className={`text-[11px] font-semibold truncate max-w-full ${
                                                            isSelected
                                                                ? 'text-indigo-600 dark:text-indigo-400'
                                                                : 'text-slate-600 dark:text-slate-400'
                                                        }`}
                                                    >
                                                        {d.name}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-col flex-1 justify-between">
                                    <div className="relative h-44 w-full pt-2">
                                        <svg
                                            viewBox="0 0 600 190"
                                            className="w-full h-full overflow-visible"
                                            preserveAspectRatio="none"
                                        >
                                            <defs>
                                                <linearGradient id="pGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
                                                    <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
                                                </linearGradient>
                                            </defs>
                                            <line
                                                x1="0"
                                                y1="30"
                                                x2="600"
                                                y2="30"
                                                stroke="currentColor"
                                                className="text-slate-200 dark:text-white/10"
                                                strokeDasharray="4 4"
                                            />
                                            <line
                                                x1="0"
                                                y1="105"
                                                x2="600"
                                                y2="105"
                                                stroke="currentColor"
                                                className="text-slate-200 dark:text-white/10"
                                                strokeDasharray="4 4"
                                            />
                                            <line
                                                x1="0"
                                                y1="180"
                                                x2="600"
                                                y2="180"
                                                stroke="currentColor"
                                                className="text-slate-200 dark:text-white/10"
                                            />

                                            <path d={`${getSmoothPath('Present')} L 600 180 L 0 180 Z`} fill="url(#pGrad)" />
                                            <path
                                                d={getSmoothPath('Present')}
                                                fill="none"
                                                stroke="#4f46e5"
                                                strokeWidth="3"
                                                strokeLinecap="round"
                                            />
                                            <path
                                                d={getSmoothPath('Leave')}
                                                fill="none"
                                                stroke="#f59e0b"
                                                strokeWidth="2"
                                                strokeLinecap="round"
                                            />
                                            <path
                                                d={getSmoothPath('Absent')}
                                                fill="none"
                                                stroke="#f43f5e"
                                                strokeWidth="2"
                                                strokeDasharray="4 4"
                                            />

                                            {chartData.map((d, i) => {
                                                const stepX = 600 / Math.max(chartData.length - 1, 1);
                                                const x = i * stepX;
                                                return (
                                                    <g
                                                        key={i}
                                                        className="cursor-pointer"
                                                        onMouseEnter={() => setActiveDayIdx(i)}
                                                        onClick={() => setActiveDayIdx(i)}
                                                    >
                                                        <circle cx={x} cy={180 - ((d.Present || 0) / maxVal) * 150} r="5" fill="#4f46e5" />
                                                        <circle cx={x} cy={180 - ((d.Leave || 0) / maxVal) * 150} r="4" fill="#f59e0b" />
                                                        <circle cx={x} cy={180 - ((d.Absent || 0) / maxVal) * 150} r="4" fill="#f43f5e" />
                                                    </g>
                                                );
                                            })}
                                        </svg>
                                    </div>
                                    <div className="flex justify-between pt-2">
                                        {chartData.map((d, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                onClick={() => setActiveDayIdx(i)}
                                                className={`text-[11px] font-semibold cursor-pointer ${
                                                    activeDayIdx === i
                                                        ? 'text-indigo-600 dark:text-indigo-400'
                                                        : 'text-slate-500 dark:text-slate-400'
                                                }`}
                                            >
                                                {d.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </Card>

                {/* Attendance Breakdown with Donut Gauge */}
                <Card className="lg:col-span-4 flex flex-col justify-between">
                    <div>
                        <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                            <Activity size={17} className="text-indigo-600 dark:text-indigo-400" />
                            Today&apos;s Distribution
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Click any row to inspect staff
                        </p>
                    </div>

                    {/* Donut Ring Gauge */}
                    <div className="flex items-center justify-center my-4">
                        <div className="relative w-28 h-28 flex items-center justify-center">
                            <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                                <circle
                                    cx="56"
                                    cy="56"
                                    r={R}
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="10"
                                    className="text-slate-100 dark:text-slate-800"
                                />
                                {absentDash > 0 && (
                                    <circle
                                        cx="56"
                                        cy="56"
                                        r={R}
                                        fill="none"
                                        stroke="#f43f5e"
                                        strokeWidth="10"
                                        strokeDasharray={`${absentDash} ${C}`}
                                        strokeDashoffset={-(presentDash + leaveDash)}
                                        strokeLinecap="butt"
                                    />
                                )}
                                {leaveDash > 0 && (
                                    <circle
                                        cx="56"
                                        cy="56"
                                        r={R}
                                        fill="none"
                                        stroke="#f59e0b"
                                        strokeWidth="10"
                                        strokeDasharray={`${leaveDash} ${C}`}
                                        strokeDashoffset={-presentDash}
                                        strokeLinecap="butt"
                                    />
                                )}
                                {presentDash > 0 && (
                                    <circle
                                        cx="56"
                                        cy="56"
                                        r={R}
                                        fill="none"
                                        stroke="#10b981"
                                        strokeWidth="10"
                                        strokeDasharray={`${presentDash} ${C}`}
                                        strokeDashoffset="0"
                                        strokeLinecap="round"
                                    />
                                )}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                                <span className="text-xl font-extrabold font-display text-slate-900 dark:text-white tabular-nums leading-none">
                                    {presentPct}%
                                </span>
                                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-1">
                                    Present
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        {pieData.map((d, i) => {
                            const barColor =
                                d.name === 'Present'
                                    ? 'bg-emerald-500'
                                    : d.name === 'Leave'
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500';
                            return (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => fetchStatusEmployees(d.name)}
                                    className="w-full text-left p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.04] border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition-all cursor-pointer"
                                >
                                    <div className="flex justify-between items-center text-xs font-semibold mb-1.5">
                                        <span className="text-slate-700 dark:text-slate-200">{d.name}</span>
                                        <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                                            {d.value}%
                                        </span>
                                    </div>
                                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-700 ${barColor}`}
                                            style={{ width: `${d.value}%` }}
                                        />
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </Card>
            </div>

            {/* Bottom Actionable Row: Pending Approvals + Quick Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Pending Approvals Widget */}
                <Card className="lg:col-span-7 flex flex-col">
                    <div className="flex items-center justify-between gap-3 mb-4">
                        <div className="flex items-center gap-2.5">
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                                <ShieldCheck size={17} className="text-indigo-600 dark:text-indigo-400" />
                                Pending Approvals
                            </h3>
                            <StatusBadge tone={pendingItems.length > 0 ? 'warning' : 'success'}>
                                {pendingItems.length} waiting
                            </StatusBadge>
                        </div>
                        {onNavigate && (
                            <Button variant="ghost" size="sm" onClick={() => onNavigate('requests')}>
                                View all <ArrowRight size={14} />
                            </Button>
                        )}
                    </div>

                    {loading ? (
                        <div className="space-y-2.5">
                            <Skeleton height={52} />
                            <Skeleton height={52} />
                        </div>
                    ) : pendingItems.length === 0 ? (
                        <EmptyState
                            icon={ShieldCheck}
                            title="All caught up"
                            description="No pending leave, out-of-location, or regularization requests right now."
                            className="py-6"
                        />
                    ) : (
                        <div className="space-y-2.5">
                            {pendingItems.slice(0, 4).map((item) => (
                                <div
                                    key={item.id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                                {item.user?.name || 'Employee'}
                                            </span>
                                            <StatusBadge tone={item.kind === 'LEAVE' ? 'warning' : 'brand'}>
                                                {item.label}
                                            </StatusBadge>
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                            {item.reason || 'Requested review'}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Button
                                            size="sm"
                                            variant="success"
                                            loading={processingId === item.id}
                                            onClick={() => handleQuickApproval(item, 'APPROVE')}
                                        >
                                            <Check size={14} /> Approve
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="danger-soft"
                                            disabled={processingId === item.id}
                                            onClick={() => handleQuickApproval(item, 'REJECT')}
                                        >
                                            <X size={14} />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>

                {/* Quick Actions & Infrastructure Snapshot */}
                <Card className="lg:col-span-5 flex flex-col justify-between">
                    <div>
                        <h3 className="text-base font-bold font-display text-slate-900 dark:text-white mb-1">
                            Quick Actions
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                            {officeCount} active office geofences configured
                        </p>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => onNavigate?.('personnel')}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 border border-slate-200/80 dark:border-white/10 hover:border-indigo-300 dark:hover:border-indigo-500/30 text-left transition-all cursor-pointer group"
                            >
                                <UserPlus size={18} className="text-indigo-600 dark:text-indigo-400 mb-2" />
                                <p className="text-xs font-bold text-slate-900 dark:text-white">Manage Staff</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Add or import CSV</p>
                            </button>

                            <button
                                type="button"
                                onClick={() => onNavigate?.('reports')}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 border border-slate-200/80 dark:border-white/10 hover:border-emerald-300 dark:hover:border-emerald-500/30 text-left transition-all cursor-pointer group"
                            >
                                <FileSpreadsheet size={18} className="text-emerald-600 dark:text-emerald-400 mb-2" />
                                <p className="text-xs font-bold text-slate-900 dark:text-white">Attendance Logs</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Export Excel / PDF</p>
                            </button>

                            <button
                                type="button"
                                onClick={() => onNavigate?.('spatial-intel')}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-sky-50 dark:hover:bg-sky-500/15 border border-slate-200/80 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-500/30 text-left transition-all cursor-pointer group"
                            >
                                <MapPin size={18} className="text-sky-600 dark:text-sky-400 mb-2" />
                                <p className="text-xs font-bold text-slate-900 dark:text-white">Office Map</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Edit geofences</p>
                            </button>

                            <button
                                type="button"
                                onClick={() => onNavigate?.('notices')}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-amber-500/15 border border-slate-200/80 dark:border-white/10 hover:border-amber-300 dark:hover:border-amber-500/30 text-left transition-all cursor-pointer group"
                            >
                                <Radio size={18} className="text-amber-600 dark:text-amber-400 mb-2" />
                                <p className="text-xs font-bold text-slate-900 dark:text-white">Post Notice</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">Holidays & alerts</p>
                            </button>
                        </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Auto-refreshes every 30s</span>
                        <span>Tip: Press Ctrl+K for Command Palette</span>
                    </div>
                </Card>
            </div>

            {/* Personnel Drill-down Drawer */}
            <AnimatePresence>
                {drawerOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setDrawerOpen(false)}
                            className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm z-[1000]"
                        />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                            className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-white/10 z-[1001] flex flex-col shadow-2xl"
                        >
                            <div className="p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-4">
                                <div>
                                    <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                                        {drawerStatus || 'All'} Employees
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {filteredDrawerEmployees.length} matching records
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setDrawerOpen(false)}
                                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-5 pb-3">
                                <div className="relative">
                                    <Search
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                        size={16}
                                    />
                                    <input
                                        type="text"
                                        placeholder="Filter by name or department..."
                                        value={drawerSearch}
                                        onChange={(e) => setDrawerSearch(e.target.value)}
                                        className="proto-input pl-10"
                                    />
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-2.5 custom-scrollbar">
                                {drawerLoading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <div
                                            key={i}
                                            className="flex items-center gap-3.5 p-3.5 rounded-xl border border-slate-100 dark:border-white/10"
                                        >
                                            <Skeleton variant="circle" width={40} height={40} />
                                            <div className="flex-1">
                                                <Skeleton width="60%" height={14} />
                                                <Skeleton width="35%" height={10} />
                                            </div>
                                        </div>
                                    ))
                                ) : filteredDrawerEmployees.length > 0 ? (
                                    filteredDrawerEmployees.map((emp) => (
                                        <div
                                            key={emp.id}
                                            className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                                    <User size={18} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                                        {emp.name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                                        {emp.sector}
                                                    </p>
                                                </div>
                                            </div>
                                            <StatusBadge
                                                tone={
                                                    drawerStatus === 'Present'
                                                        ? 'success'
                                                        : drawerStatus === 'Absent'
                                                        ? 'danger'
                                                        : 'warning'
                                                }
                                                dot
                                            >
                                                {drawerStatus}
                                            </StatusBadge>
                                        </div>
                                    ))
                                ) : (
                                    <div className="text-center py-16 text-sm text-slate-500 dark:text-slate-400">
                                        No employees match your filter.
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};

export default DashboardView;
