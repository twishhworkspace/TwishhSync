import React, { useState, useEffect, Suspense, lazy, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from './api/axios';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';

const LandingView = lazy(() => import('./views/LandingView'));
const LoginView = lazy(() => import('./views/LoginView'));
const DashboardView = lazy(() => import('./views/DashboardView'));
const PersonnelView = lazy(() => import('./views/PersonnelView'));
const DepartmentsView = lazy(() => import('./views/DepartmentsView'));
const ReportsView = lazy(() => import('./views/ReportsView'));
const RequestsView = lazy(() => import('./views/RequestsView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const PunchTerminal = lazy(() => import('./views/PunchTerminal'));
const MyHistoryView = lazy(() => import('./views/MyHistoryView'));
const CompanySupportView = lazy(() => import('./views/CompanySupportView'));
const SpatialIntelView = lazy(() => import('./views/SpatialIntelView'));
const NoticesView = lazy(() => import('./views/NoticesView'));
const MasterAdminView = lazy(() => import('./views/MasterAdminView'));

import GlobalSidebar from './components/GlobalSidebar';
import Topbar from './components/Topbar';
import MobileBottomNav from './components/MobileBottomNav';
import ToastContainer from './components/Toast';
import AxiosInterceptor from './components/AxiosInterceptor';
import GlobalBugReport from './components/GlobalBugReport';
import { useOfflineSync } from './hooks/useOfflineSync';
import { useShiftReminders } from './hooks/useShiftReminders';

const ViewLoader = () => (
    <div className="w-full h-full min-h-[300px] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-200 dark:border-indigo-500/30 border-t-indigo-600 dark:border-t-indigo-400 animate-spin" />
    </div>
);

const AppContent = () => {
    const { user, signup, logout, loading } = useAuth();
    const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    const [view, setView] = useState(isStandalone ? 'login' : 'landing');
    const [selectedUser, setSelectedUser] = useState('');
    const [range, setRange] = useState('all');
    const [customDates, setCustomDates] = useState({ start: '', end: '' });
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try {
            return localStorage.getItem('twishhsync-sidebar-collapsed') === 'true';
        } catch {
            return false;
        }
    });
    const [globalSearch, setGlobalSearch] = useState('');
    const [feedbackOpen, setFeedbackOpen] = useState(false);
    const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);

    useOfflineSync();
    useShiftReminders(user);

    const refreshPendingCount = useCallback(async () => {
        if (!user || (user.role !== 'ADMIN' && user.role !== 'COMPANY_ADMIN')) return;
        try {
            const [outRes, leaveRes, regRes] = await Promise.allSettled([
                axios.get('admin/requests/out-location?status=PENDING'),
                axios.get('admin/requests/leave?status=PENDING'),
                axios.get('admin/requests/regularization?status=PENDING'),
            ]);
            const total =
                (outRes.status === 'fulfilled' && Array.isArray(outRes.value.data) ? outRes.value.data.length : 0) +
                (leaveRes.status === 'fulfilled' && Array.isArray(leaveRes.value.data) ? leaveRes.value.data.length : 0) +
                (regRes.status === 'fulfilled' && Array.isArray(regRes.value.data) ? regRes.value.data.length : 0);
            setPendingApprovalsCount(total);
        } catch {
            // Silent fail for badge
        }
    }, [user]);

    useEffect(() => {
        refreshPendingCount();
    }, [refreshPendingCount]);

    const handleToggleCollapse = () => {
        setSidebarCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem('twishhsync-sidebar-collapsed', String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    };

    useEffect(() => {
        if (loading) return;

        if (!user) {
            localStorage.removeItem('activeView');
            if (isStandalone) {
                setView((prev) => (prev === 'login' ? prev : 'login'));
            } else {
                setView((prev) => (prev === 'login' ? prev : 'landing'));
            }
        } else if (user.role === 'SUPER_ADMIN') {
            const saved = localStorage.getItem('activeView');
            const superAdminViews = [
                'master-dashboard',
                'master-companies',
                'support-hub',
                'broadcasts',
                'master-profile',
            ];
            if (saved && superAdminViews.includes(saved)) {
                setView(saved);
            } else {
                setView('master-dashboard');
            }
        } else if (user.role === 'EMPLOYEE') {
            const saved = localStorage.getItem('activeView');
            const allowedEmployeeViews = ['terminal', 'my-history', 'requests', 'settings'];
            setView((prev) => {
                if (allowedEmployeeViews.includes(prev)) return prev;
                if (saved && allowedEmployeeViews.includes(saved)) return saved;
                return 'terminal';
            });
        } else {
            const saved = localStorage.getItem('activeView');
            const adminViews = [
                'dashboard',
                'personnel',
                'departments',
                'reports',
                'spatial-intel',
                'requests',
                'support',
                'settings',
                'notices',
            ];
            if (saved && adminViews.includes(saved)) {
                setView(saved);
            } else {
                setView('dashboard');
            }
            setSidebarOpen(false);
        }
    }, [user, isStandalone, loading]);

    useEffect(() => {
        if (user && view && view !== 'login' && view !== 'landing') {
            localStorage.setItem('activeView', view);
        }
        setSidebarOpen(false);
    }, [view, user]);

    const handleNavigateToReport = (userId) => {
        setSelectedUser(userId);
        setView('reports');
    };

    let content;
    if (loading) {
        content = (
            <div className="h-screen w-screen bg-slate-50 dark:bg-[#090D16] flex flex-col items-center justify-center relative select-none overflow-hidden">
                <div className="flex flex-col items-center z-10">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center p-2">
                            <img src="/logo.png" alt="TwishhSync Logo" className="w-full h-full object-contain" />
                        </div>
                        <span className="text-2xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
                            Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                        </span>
                    </div>

                    <div className="w-52 h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden relative mb-3">
                        <motion.div
                            className="absolute top-0 bottom-0 bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 w-1/3 rounded-full"
                            animate={{ left: ['-35%', '100%'] }}
                            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                        />
                    </div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Loading your workspace...
                    </p>
                </div>
            </div>
        );
    } else if (!user) {
        if (view === 'login') {
            content = (
                <Suspense fallback={<ViewLoader />}>
                    <LoginView onBack={() => setView('landing')} isStandalone={isStandalone} />
                </Suspense>
            );
        } else {
            content = (
                <Suspense fallback={<ViewLoader />}>
                    <LandingView
                        onLogin={() => setView('login')}
                        onSignup={async (data) => {
                            if (data) await signup(data);
                            else setView('login');
                        }}
                    />
                </Suspense>
            );
        }
    } else {
        content = (
            <div className="flex h-dvh bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 font-sans selection:bg-indigo-500/20 overflow-hidden relative">
                <GlobalSidebar
                    user={user}
                    view={view}
                    setView={setView}
                    onLogout={logout}
                    isOpen={sidebarOpen}
                    setIsOpen={setSidebarOpen}
                    collapsed={sidebarCollapsed}
                    onToggleCollapse={handleToggleCollapse}
                    pendingApprovalsCount={pendingApprovalsCount}
                />

                <main className="flex-1 flex flex-col relative overflow-hidden min-w-0">
                    <Topbar
                        user={user}
                        view={view}
                        setView={setView}
                        setGlobalSearch={setGlobalSearch}
                        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
                        onOpenFeedback={() => setFeedbackOpen(true)}
                    />

                    <AnimatePresence mode="wait">
                        <motion.div
                            key={view}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18 }}
                            className={`flex-1 p-4 md:p-7 overflow-y-auto relative z-10 custom-scrollbar ${
                                user.role === 'EMPLOYEE' ? 'pb-24 lg:pb-8' : ''
                            }`}
                        >
                            <Suspense fallback={<ViewLoader />}>
                                {[
                                    'master-dashboard',
                                    'master-companies',
                                    'support-hub',
                                    'broadcasts',
                                    'master-profile',
                                ].includes(view) && <MasterAdminView currentView={view} setGlobalView={setView} />}

                                {view === 'dashboard' && (
                                    <DashboardView
                                        onNavigate={setView}
                                        onPendingCountChange={setPendingApprovalsCount}
                                    />
                                )}
                                {view === 'personnel' && (
                                    <PersonnelView
                                        onNavigateToReport={handleNavigateToReport}
                                        globalSearch={globalSearch}
                                    />
                                )}
                                {view === 'departments' && <DepartmentsView />}
                                {view === 'reports' && (
                                    <ReportsView
                                        selectedUser={selectedUser}
                                        setSelectedUser={setSelectedUser}
                                        range={range}
                                        setRange={setRange}
                                        customDates={customDates}
                                        setCustomDates={setCustomDates}
                                        globalSearch={globalSearch}
                                    />
                                )}
                                {view === 'spatial-intel' && <SpatialIntelView />}
                                {view === 'requests' && <RequestsView onPendingChange={refreshPendingCount} />}
                                {view === 'support' && <CompanySupportView />}
                                {view === 'terminal' && <PunchTerminal />}
                                {view === 'my-history' && <MyHistoryView />}
                                {view === 'settings' && <SettingsView />}
                                {view === 'notices' && <NoticesView />}
                            </Suspense>
                        </motion.div>
                    </AnimatePresence>
                </main>

                <MobileBottomNav user={user} view={view} setView={setView} />
                <GlobalBugReport open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
            </div>
        );
    }

    return (
        <>
            {content}
            <ToastContainer />
        </>
    );
};

const App = () => (
    <ThemeProvider>
        <AuthProvider>
            <ToastProvider>
                <AxiosInterceptor>
                    <AppContent />
                </AxiosInterceptor>
            </ToastProvider>
        </AuthProvider>
    </ThemeProvider>
);

export default App;
