import React, { useState, useEffect, useMemo } from 'react';
import {
    Wifi,
    WifiOff,
    Bell,
    ChevronRight,
    Search,
    Menu,
    Sun,
    Moon,
    X,
    Settings,
    MessageSquarePlus,
    LayoutDashboard,
    Users,
    Briefcase,
    Map,
    FileText,
    ShieldCheck,
    Radio,
    Clock,
    CornerDownLeft,
    Calendar,
    MapPin,
    CheckCircle2,
    XCircle,
    RefreshCw,
    CloudOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import OfflineQueueDrawer from './OfflineQueueDrawer';
import { offlineStore, OFFLINE_QUEUE_EVENT, OPEN_OFFLINE_DRAWER_EVENT } from '../utils/offlineStore';

const Topbar = ({ user, view, setView, onToggleSidebar, setGlobalSearch, onOpenFeedback }) => {
    const { isDark, toggleTheme } = useTheme();
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [feedItems, setFeedItems] = useState([]);
    const [feedFilter, setFeedFilter] = useState('all'); // all | approvals | notices
    const [feedLoading, setFeedLoading] = useState(false);
    const [employees, setEmployees] = useState([]);
    const [showHistory, setShowHistory] = useState(false);
    const [seenIds, setSeenIds] = useState(() => {
        try {
            const raw = localStorage.getItem(`twishh-notif-seen-${user?.id || 'anon'}`);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });
    const [showProfileCard, setShowProfileCard] = useState(false);
    const [queueCount, setQueueCount] = useState(0);
    const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);

    // Command Palette Modal (Ctrl+K / Cmd+K)
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [paletteQuery, setPaletteQuery] = useState('');
    const [activeIdx, setActiveIdx] = useState(0);

    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN';
    const isSuper = user?.role === 'SUPER_ADMIN';

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen((prev) => !prev);
                setPaletteQuery('');
                setActiveIdx(0);
            } else if (e.key === 'Escape') {
                setPaletteOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    useEffect(() => {
        const refreshQueueCount = async () => {
            try {
                const list = await offlineStore.getPendingPunches();
                setQueueCount(Array.isArray(list) ? list.length : 0);
            } catch {
                // Ignore IDB errors
            }
        };
        refreshQueueCount();
        const onOpenDrawer = () => setQueueDrawerOpen(true);
        window.addEventListener(OFFLINE_QUEUE_EVENT, refreshQueueCount);
        window.addEventListener(OPEN_OFFLINE_DRAWER_EVENT, onOpenDrawer);
        return () => {
            window.removeEventListener(OFFLINE_QUEUE_EVENT, refreshQueueCount);
            window.removeEventListener(OPEN_OFFLINE_DRAWER_EVENT, onOpenDrawer);
        };
    }, []);

    const loadNotificationsFeed = useMemo(
        () => async () => {
            if (!user || user.role === 'SUPER_ADMIN') return;
            setFeedLoading(true);
            try {
                const requests = [axios.get('attendance/notices')];
                if (user.role === 'EMPLOYEE') {
                    requests.push(axios.get('leave/my'));
                    requests.push(axios.get('out-location/my'));
                } else {
                    requests.push(axios.get('admin/requests/leave?status=PENDING'));
                    requests.push(axios.get('admin/requests/out-location?status=PENDING'));
                }

                const [noticeRes, leaveRes, outRes] = await Promise.allSettled(requests);
                const combined = [];
                const nowMs = Date.now();
                const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

                if (noticeRes.status === 'fulfilled' && Array.isArray(noticeRes.value.data)) {
                    noticeRes.value.data.forEach((n) => {
                        const dateRef = n.scheduledDate ? new Date(n.scheduledDate) : new Date(n.createdAt);
                        const isHoliday = n.type === 'HOLIDAY';
                        const isUpcomingHoliday =
                            isHoliday && dateRef.getTime() >= nowMs - 86400000 && dateRef.getTime() <= nowMs + fourteenDaysMs;
                        combined.push({
                            id: `notice-${n.id}`,
                            category: 'notices',
                            kind: isHoliday ? (isUpcomingHoliday ? 'UPCOMING HOLIDAY' : 'HOLIDAY') : 'NOTICE',
                            tone: isHoliday ? 'success' : 'brand',
                            title: n.title,
                            message: n.message,
                            timestamp: n.scheduledDate || n.createdAt,
                            targetView: isAdmin ? 'notices' : 'terminal',
                        });
                    });
                }

                if (leaveRes.status === 'fulfilled' && Array.isArray(leaveRes.value.data)) {
                    leaveRes.value.data.slice(0, 10).forEach((l) => {
                        if (user.role === 'EMPLOYEE' && l.status === 'PENDING') return;
                        combined.push({
                            id: `leave-${l.id}-${l.status}`,
                            category: 'approvals',
                            kind:
                                user.role === 'EMPLOYEE'
                                    ? `LEAVE ${l.status}`
                                    : 'LEAVE REQUEST',
                            tone: l.status === 'APPROVED' ? 'success' : l.status === 'REJECTED' ? 'danger' : 'warning',
                            title:
                                user.role === 'EMPLOYEE'
                                    ? `${l.type || 'Leave'} (${l.status.toLowerCase()})`
                                    : `${l.user?.name || 'Employee'} requested leave`,
                            message: `${new Date(l.startDate).toLocaleDateString('en-GB')} – ${new Date(
                                l.endDate
                            ).toLocaleDateString('en-GB')}${l.reason ? ` • ${l.reason}` : ''}`,
                            timestamp: l.updatedAt || l.createdAt,
                            targetView: 'requests',
                        });
                    });
                }

                if (outRes.status === 'fulfilled' && Array.isArray(outRes.value.data)) {
                    outRes.value.data.slice(0, 10).forEach((o) => {
                        if (user.role === 'EMPLOYEE' && o.status === 'PENDING') return;
                        combined.push({
                            id: `out-${o.id}-${o.status}`,
                            category: 'approvals',
                            kind:
                                user.role === 'EMPLOYEE'
                                    ? `REMOTE PUNCH ${o.status}`
                                    : 'REMOTE PUNCH',
                            tone: o.status === 'APPROVED' ? 'success' : o.status === 'REJECTED' ? 'danger' : 'warning',
                            title:
                                user.role === 'EMPLOYEE'
                                    ? `Out-of-location request ${o.status.toLowerCase()}`
                                    : `${o.user?.name || 'Employee'} remote check-in`,
                            message: o.reason || 'Field / remote location punch request',
                            timestamp: o.updatedAt || o.createdAt,
                            targetView: 'requests',
                        });
                    });
                }

                combined.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                setFeedItems(combined);
            } catch (err) {
                console.error('Notification feed sync failed:', err);
            } finally {
                setFeedLoading(false);
            }
        },
        [user, isAdmin]
    );

    useEffect(() => {
        const fetchEmployees = async () => {
            if (!user || user.role === 'SUPER_ADMIN' || user.role === 'EMPLOYEE') return;
            try {
                const empRes = await axios.get('admin/employees');
                setEmployees(Array.isArray(empRes.data) ? empRes.data : []);
            } catch {
                // Silent ignore
            }
        };
        fetchEmployees();
        loadNotificationsFeed();
    }, [user, loadNotificationsFeed]);

    const unreadCount = useMemo(
        () => feedItems.filter((item) => !seenIds.includes(item.id)).length,
        [feedItems, seenIds]
    );

    const markAllAsRead = (items = feedItems) => {
        const nextIds = Array.from(new Set([...seenIds, ...items.map((i) => i.id)])).slice(-150);
        setSeenIds(nextIds);
        try {
            localStorage.setItem(`twishh-notif-seen-${user?.id || 'anon'}`, JSON.stringify(nextIds));
        } catch {
            // Ignore storage limits
        }
    };

    const handleOpenHistory = () => {
        setShowHistory(true);
        loadNotificationsFeed();
    };

    const visibleFeedItems = useMemo(() => {
        if (feedFilter === 'all') return feedItems;
        return feedItems.filter((i) => i.category === feedFilter);
    }, [feedItems, feedFilter]);

    const viewTitles = {
        dashboard: 'Dashboard',
        personnel: 'Employees',
        departments: 'Departments',
        offices: 'Office Locations',
        reports: 'Attendance Logs',
        'spatial-intel': 'Office Locations',
        requests: 'Pending Approvals',
        support: 'Support',
        terminal: 'Check In / Out',
        'my-history': 'My Attendance',
        settings: 'Settings',
        notices: 'Notices & Holidays',
        'master-dashboard': 'Platform Overview',
        'master-companies': 'Companies',
        'support-hub': 'Support Center',
        broadcasts: 'System Alerts',
        'master-profile': 'Master Admin Profile',
    };

    const paletteCommands = useMemo(() => {
        const q = paletteQuery.toLowerCase().trim();
        const navActions = isSuper
            ? [
                  { id: 'nav-md', group: 'Navigate', label: 'Platform Overview', icon: LayoutDashboard, run: () => setView('master-dashboard') },
                  { id: 'nav-mc', group: 'Navigate', label: 'Companies', icon: Users, run: () => setView('master-companies') },
                  { id: 'nav-ms', group: 'Navigate', label: 'Support Center', icon: MessageSquarePlus, run: () => setView('support-hub') },
                  { id: 'nav-mb', group: 'Navigate', label: 'System Alerts', icon: Radio, run: () => setView('broadcasts') },
              ]
            : isAdmin
            ? [
                  { id: 'nav-d', group: 'Navigate', label: 'Dashboard', icon: LayoutDashboard, run: () => setView('dashboard') },
                  { id: 'nav-r', group: 'Navigate', label: 'Attendance Logs', icon: FileText, run: () => setView('reports') },
                  { id: 'nav-a', group: 'Navigate', label: 'Pending Approvals', icon: ShieldCheck, run: () => setView('requests') },
                  { id: 'nav-p', group: 'Navigate', label: 'Employees', icon: Users, run: () => setView('personnel') },
                  { id: 'nav-dp', group: 'Navigate', label: 'Departments', icon: Briefcase, run: () => setView('departments') },
                  { id: 'nav-sp', group: 'Navigate', label: 'Office Locations & Map', icon: Map, run: () => setView('spatial-intel') },
                  { id: 'nav-n', group: 'Navigate', label: 'Notices & Holidays', icon: Radio, run: () => setView('notices') },
                  { id: 'nav-st', group: 'Navigate', label: 'Settings', icon: Settings, run: () => setView('settings') },
              ]
            : [
                  { id: 'nav-t', group: 'Navigate', label: 'Check In / Out', icon: ShieldCheck, run: () => setView('terminal') },
                  { id: 'nav-h', group: 'Navigate', label: 'My Attendance History', icon: Clock, run: () => setView('my-history') },
                  { id: 'nav-req', group: 'Navigate', label: 'Leave Requests', icon: FileText, run: () => setView('requests') },
                  { id: 'nav-st', group: 'Navigate', label: 'Profile & Passkeys', icon: Settings, run: () => setView('settings') },
              ];

        const quickCmds = [
            {
                id: 'cmd-theme',
                group: 'Actions',
                label: isDark ? 'Switch to Crisp Light Mode' : 'Switch to Dark Mode',
                icon: isDark ? Sun : Moon,
                run: toggleTheme,
            },
            {
                id: 'cmd-feedback',
                group: 'Actions',
                label: 'Send Feedback or Report Bug',
                icon: MessageSquarePlus,
                run: () => onOpenFeedback?.(),
            },
        ];

        const empMatches =
            isAdmin && q.length >= 1
                ? employees
                      .filter(
                          (e) =>
                              e.name?.toLowerCase().includes(q) ||
                              e.email?.toLowerCase().includes(q)
                      )
                      .slice(0, 5)
                      .map((e) => ({
                          id: `emp-${e.id}`,
                          group: 'Employees',
                          label: `${e.name} (${e.email})`,
                          icon: Users,
                          run: () => {
                              setGlobalSearch(e.name);
                              setView('personnel');
                          },
                      }))
                : [];

        const combined = [...empMatches, ...navActions, ...quickCmds];
        if (!q) return combined.slice(0, 9);
        return combined.filter(
            (item) =>
                item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
        );
    }, [paletteQuery, isSuper, isAdmin, employees, isDark, setView, toggleTheme, onOpenFeedback, setGlobalSearch]);

    const runPaletteItem = (item) => {
        if (!item) return;
        item.run?.();
        setPaletteOpen(false);
        setPaletteQuery('');
    };

    return (
        <>
            <header className="h-16 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between px-4 md:px-7 relative z-[150] bg-white/85 dark:bg-slate-950/85 backdrop-blur-md shrink-0">
                {/* Left: Menu Trigger, Breadcrumb & Command Palette Trigger */}
                <div className="flex items-center gap-3 md:gap-5 min-w-0">
                    <button
                        type="button"
                        onClick={onToggleSidebar}
                        aria-label="Open navigation menu"
                        className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        <Menu size={20} />
                    </button>

                    <div className="flex items-center gap-2 min-w-0">
                        <span className="hidden md:inline text-xs font-semibold text-slate-400 dark:text-slate-500">
                            TwishhSync
                        </span>
                        <ChevronRight size={14} className="hidden md:inline text-slate-300 dark:text-slate-600" />
                        <h2 className="text-sm sm:text-base font-bold font-display text-slate-900 dark:text-white truncate">
                            {viewTitles[view] || 'Workspace'}
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setPaletteOpen(true);
                            setPaletteQuery('');
                            setActiveIdx(0);
                        }}
                        className="hidden sm:flex items-center justify-between gap-4 ml-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:border-indigo-300 dark:hover:border-indigo-500/40 text-xs text-slate-500 dark:text-slate-400 w-48 md:w-64 transition-colors cursor-pointer"
                    >
                        <span className="flex items-center gap-2 truncate">
                            <Search size={14} />
                            <span>Search or jump to...</span>
                        </span>
                        <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded text-slate-500 dark:text-slate-400 shrink-0">
                            Ctrl+K
                        </kbd>
                    </button>
                </div>

                {/* Right: Search (mobile), Network Pill, Theme Toggle, Feedback, Notices & User Popover */}
                <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => {
                            setPaletteOpen(true);
                            setPaletteQuery('');
                            setActiveIdx(0);
                        }}
                        aria-label="Search or jump to"
                        title="Search or jump to"
                        className="sm:hidden p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        <Search size={17} />
                    </button>
                    {(queueCount > 0 || !isOnline) && user?.role === 'EMPLOYEE' && (
                        <button
                            type="button"
                            onClick={() => setQueueDrawerOpen(true)}
                            aria-label="Open offline sync queue"
                            title="Offline Sync Queue"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-colors cursor-pointer"
                        >
                            <CloudOff size={14} />
                            <span className="tabular-nums">
                                {queueCount > 0 ? `Queue (${queueCount})` : 'Offline'}
                            </span>
                        </button>
                    )}

                    <div
                        className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                            isOnline
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20'
                        }`}
                    >
                        {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
                        <span>{isOnline ? 'Online' : 'Offline'}</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => onOpenFeedback?.()}
                        aria-label="Send feedback"
                        title="Send Feedback"
                        className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        <MessageSquarePlus size={17} />
                    </button>

                    <button
                        type="button"
                        onClick={toggleTheme}
                        aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        {isDark ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} className="text-slate-700" />}
                    </button>

                    {user?.role !== 'SUPER_ADMIN' && (
                        <button
                            type="button"
                            onClick={handleOpenHistory}
                            aria-label="Open notifications"
                            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative cursor-pointer"
                        >
                            <Bell size={17} />
                            {unreadCount > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-indigo-600 rounded-full text-[10px] font-bold flex items-center justify-center text-white ring-2 ring-white dark:ring-slate-950">
                                    {unreadCount}
                                </span>
                            )}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setShowProfileCard((prev) => !prev)}
                        className="flex items-center gap-2.5 pl-1 pr-1.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    >
                        <div className="text-right hidden sm:block">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                                {user?.name}
                            </p>
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 capitalize leading-tight">
                                {user?.role?.toLowerCase().replace(/_/g, ' ')}
                            </p>
                        </div>
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                        </div>
                    </button>
                </div>

                <AnimatePresence>
                    {showProfileCard && (
                        <>
                            <div
                                className="fixed inset-0 z-[190] bg-transparent"
                                onClick={() => setShowProfileCard(false)}
                            />
                            <motion.div
                                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ duration: 0.15 }}
                                className="absolute right-4 md:right-7 top-[4.4rem] w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-2xl z-[200]"
                            >
                                <div className="flex flex-col items-center text-center pb-4 border-b border-slate-100 dark:border-white/10">
                                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-bold text-xl shadow-md mb-2.5">
                                        {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                                    </div>
                                    <h4 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                                        {user?.name}
                                    </h4>
                                    <span className="mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 capitalize">
                                        {user?.role?.toLowerCase().replace(/_/g, ' ')}
                                    </span>
                                </div>

                                <div className="py-4 space-y-3 text-left text-xs">
                                    <div>
                                        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                                            Email
                                        </span>
                                        <span className="font-medium text-slate-800 dark:text-slate-200 break-all">
                                            {user?.email || 'N/A'}
                                        </span>
                                    </div>
                                    {user?.mobileNumber && (
                                        <div>
                                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                                                Mobile
                                            </span>
                                            <span className="font-medium font-mono text-slate-800 dark:text-slate-200">
                                                {user?.mobileNumber}
                                            </span>
                                        </div>
                                    )}
                                    {user?.company?.name && (
                                        <div>
                                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                                                Company
                                            </span>
                                            <span className="font-medium text-slate-800 dark:text-slate-200">
                                                {user?.company?.name}
                                            </span>
                                        </div>
                                    )}
                                    {user?.sector?.name && (
                                        <div>
                                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                                                Department
                                            </span>
                                            <span className="font-medium text-slate-800 dark:text-slate-200">
                                                {user?.sector?.name}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowProfileCard(false);
                                            setView(user?.role === 'SUPER_ADMIN' ? 'master-profile' : 'settings');
                                        }}
                                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                        <Settings size={14} />
                                        Profile
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowProfileCard(false)}
                                        className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-white/5 dark:hover:bg-white/10 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                        Close
                                    </button>
                                </div>
                            </motion.div>
                        </>
                    )}
                </AnimatePresence>
            </header>

            {/* Command Palette Modal (Ctrl+K) */}
            <AnimatePresence>
                {paletteOpen && (
                    <div
                        className="fixed inset-0 z-[3000] bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
                        onClick={() => setPaletteOpen(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: -12, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -12, scale: 0.97 }}
                            transition={{ duration: 0.14 }}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden"
                        >
                            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-white/10">
                                <Search size={17} className="text-slate-400 shrink-0" />
                                <input
                                    type="text"
                                    autoFocus
                                    value={paletteQuery}
                                    onChange={(e) => {
                                        setPaletteQuery(e.target.value);
                                        setActiveIdx(0);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            setActiveIdx((i) => Math.min(i + 1, Math.max(paletteCommands.length - 1, 0)));
                                        } else if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            setActiveIdx((i) => Math.max(i - 1, 0));
                                        } else if (e.key === 'Enter' && paletteCommands[activeIdx]) {
                                            e.preventDefault();
                                            runPaletteItem(paletteCommands[activeIdx]);
                                        }
                                    }}
                                    placeholder="Type a page, action, or employee name..."
                                    className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                                />
                                <kbd className="px-2 py-0.5 text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 rounded">
                                    ESC
                                </kbd>
                            </div>

                            <div className="max-h-[340px] overflow-y-auto p-2 custom-scrollbar">
                                {paletteCommands.length === 0 ? (
                                    <p className="py-8 text-center text-xs text-slate-500">
                                        No matching pages or employees.
                                    </p>
                                ) : (
                                    paletteCommands.map((cmd, idx) => {
                                        const Icon = cmd.icon;
                                        const active = idx === activeIdx;
                                        return (
                                            <button
                                                key={cmd.id}
                                                type="button"
                                                onMouseEnter={() => setActiveIdx(idx)}
                                                onClick={() => runPaletteItem(cmd)}
                                                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                                                    active
                                                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 font-semibold'
                                                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <Icon size={16} className="shrink-0 opacity-75" />
                                                    <span className="truncate">{cmd.label}</span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-[11px] text-slate-400 font-medium">
                                                        {cmd.group}
                                                    </span>
                                                    {active && <CornerDownLeft size={13} />}
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Notifications Slide-Over Drawer */}
            <AnimatePresence>
                {showHistory && (
                    <div
                        className="fixed inset-0 z-[2000] bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
                        onClick={() => setShowHistory(false)}
                    >
                        <motion.div
                            initial={{ x: '100%', opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            exit={{ x: '100%', opacity: 0 }}
                            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-0 h-full w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col"
                        >
                            <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 space-y-3 shrink-0">
                                <div className="flex justify-between items-center gap-2">
                                    <div>
                                        <h3 className="font-bold font-display text-lg text-slate-900 dark:text-white flex items-center gap-2">
                                            <span className="w-2 h-2 bg-indigo-600 rounded-full" />
                                            Activity &amp; Notification Feed
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            Leave approvals, remote punches, notices, and upcoming holidays
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {unreadCount > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => markAllAsRead()}
                                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
                                            >
                                                Mark all read
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={loadNotificationsFeed}
                                            aria-label="Refresh feed"
                                            title="Refresh feed"
                                            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <RefreshCw size={16} className={feedLoading ? 'animate-spin' : ''} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setShowHistory(false)}
                                            aria-label="Close notifications"
                                            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <X size={20} />
                                        </button>
                                    </div>
                                </div>

                                <div className="flex gap-1.5">
                                    {[
                                        { id: 'all', label: 'All' },
                                        { id: 'approvals', label: 'Approvals & Leaves' },
                                        { id: 'notices', label: 'Notices & Holidays' },
                                    ].map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => setFeedFilter(t.id)}
                                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                                feedFilter === t.id
                                                    ? 'bg-indigo-600 text-white'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                            }`}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                                {visibleFeedItems.length === 0 ? (
                                    <div className="py-20 text-center">
                                        <Bell size={36} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
                                        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                            {feedLoading ? 'Loading updates...' : 'No notifications in this category.'}
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {visibleFeedItems.map((item) => {
                                            const nDate = new Date(item.timestamp);
                                            const isUnread = !seenIds.includes(item.id);
                                            const toneCls =
                                                item.tone === 'success'
                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25'
                                                    : item.tone === 'danger'
                                                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25'
                                                    : item.tone === 'warning'
                                                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/25'
                                                    : 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/25';

                                            return (
                                                <div
                                                    key={item.id}
                                                    className={`p-4 rounded-2xl border transition-colors ${
                                                        isUnread
                                                            ? 'bg-indigo-50/40 dark:bg-indigo-500/[0.06] border-indigo-200 dark:border-indigo-500/30'
                                                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-white/10'
                                                    }`}
                                                >
                                                    <div className="mb-2 flex justify-between items-center gap-2">
                                                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                                                            {item.kind.includes('HOLIDAY') ? (
                                                                <Calendar size={12} className="text-emerald-600 dark:text-emerald-400" />
                                                            ) : item.kind.includes('REMOTE') ? (
                                                                <MapPin size={12} className="text-indigo-600 dark:text-indigo-400" />
                                                            ) : item.tone === 'success' ? (
                                                                <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />
                                                            ) : item.tone === 'danger' ? (
                                                                <XCircle size={12} className="text-rose-600 dark:text-rose-400" />
                                                            ) : null}
                                                            {nDate.toLocaleDateString('en-GB', {
                                                                day: '2-digit',
                                                                month: 'short',
                                                                year: 'numeric',
                                                            })}
                                                        </span>
                                                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${toneCls}`}>
                                                            {item.kind}
                                                        </span>
                                                    </div>
                                                    <h4 className="text-sm sm:text-base font-bold font-display text-slate-900 dark:text-white mb-1">
                                                        {item.title}
                                                    </h4>
                                                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                                                        {item.message}
                                                    </p>
                                                    <div className="mt-3 flex justify-end">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                markAllAsRead([item]);
                                                                setShowHistory(false);
                                                                setView(item.targetView);
                                                            }}
                                                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                                        >
                                                            Open {item.category === 'approvals' ? 'Requests' : isAdmin ? 'Notices' : 'Workspace'} →
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <OfflineQueueDrawer
                open={queueDrawerOpen}
                onClose={() => setQueueDrawerOpen(false)}
            />
        </>
    );
};

export default Topbar;
