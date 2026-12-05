import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ShieldCheck,
    Navigation,
    TrendingUp,
    Monitor,
    ChevronRight,
    Mail,
    Users,
    CheckCircle2,
    Clock,
    AlertCircle,
    ShieldAlert,
    Zap,
    Factory,
    Stethoscope,
    PieChart as PieIcon,
    FileText,
    MapPin,
    Menu,
    X,
    Sun,
    Moon,
    Building2,
    Lock,
} from 'lucide-react';
import AmbientBackground from '../components/AmbientBackground';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { Button, Modal } from '../components/ui';

const LandingView = ({ onLogin, onSignup }) => {
    const { isInstallable, installPWA } = usePWAInstall();
    const isStandalone =
        typeof window !== 'undefined' &&
        (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
    const { showToast } = useToast();
    const { isDark, toggleTheme } = useTheme();

    const [showInstallGuide, setShowInstallGuide] = useState(false);
    const [isProvisioning, setIsProvisioning] = useState(false);
    const [activeTab, setActiveTab] = useState(0);
    const [showMobileMenu, setShowMobileMenu] = useState(false);
    const [infoModal, setInfoModal] = useState(null);

    // Sandbox and ROI States
    const [numEmployees, setNumEmployees] = useState(50);
    const [hourlyWage, setHourlyWage] = useState(35);
    const [nodeLocation, setNodeLocation] = useState({ x: 180, y: 150 });

    const cx = 150;
    const cy = 140;
    const dx = nodeLocation.x - cx;
    const dy = nodeLocation.y - cy;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const isInside = distance <= 75;

    const hoursSavedWeekly = Math.round(numEmployees * 0.5);
    const buddyPunchingLeakageStopped = Math.round(numEmployees * 40 * hourlyWage * 0.03);
    const totalAnnualReturn = Math.round((hoursSavedWeekly * hourlyWage + buddyPunchingLeakageStopped) * 52);

    const fadeInUp = {
        hidden: { opacity: 0, y: 24 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
    };

    const scrollToQuickStart = () => {
        const el = document.getElementById('quick-start-card');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
    };

    const handleDirectInstall = () => {
        if (isInstallable) {
            installPWA();
        } else {
            const ua = typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';
            const isIOS = /ipad|iphone|ipod/.test(ua) && !window.MSStream;
            const isAndroid = /android/.test(ua);

            if (isIOS) {
                showToast("Safari iOS: Tap Share and select 'Add to Home Screen' to install.", 'info');
            } else if (isAndroid) {
                showToast("Android: Tap the browser menu and select 'Install app'.", 'info');
            } else {
                showToast("Desktop: Click the Install icon in your browser's address bar.", 'info');
            }
        }
    };

    const featureTabs = [
        {
            n: 'Smart Geofencing',
            i: <Navigation size={16} />,
            t: 'Intelligent Perimeter Sync',
            d: 'Our Smart Geofencing engine verifies employees are inside your defined office perimeter before allowing check-ins.',
            f: [
                'High-precision GPS site verification',
                'Instant check-in via mobile web or PWA',
                'Configurable branch radius boundaries',
                'Automated payroll-ready shift logs',
            ],
        },
        {
            n: 'Passkeys & Security',
            i: <ShieldCheck size={16} />,
            t: 'Biometric Passkey Protocol',
            d: 'Reduce credential friction with FIDO2 passkeys and hardware-bound device verification to prevent proxy logins.',
            f: [
                'FIDO2 passwordless authentication',
                'Face ID, Touch ID & Windows Hello support',
                'Single-device binding for field staff',
                'Multi-device access for administrators',
            ],
        },
        {
            n: 'Live Location Map',
            i: <MapPin size={16} />,
            t: 'Real-Time Spatial Oversight',
            d: 'Create virtual perimeters around offices or project sites and review verified check-in density on an interactive map.',
            f: [
                'Multi-branch perimeter configuration',
                'Shift window enforcement per location',
                'Live workforce heatmap overview',
                'Location audit trails on every punch',
            ],
        },
        {
            n: 'Reports & Analytics',
            i: <TrendingUp size={16} />,
            t: 'Data-Driven Workforce Insights',
            d: 'Turn daily punch events into clean summaries with automated late detection, regularization approvals, and instant exports.',
            f: [
                'Weekly, monthly & custom date filters',
                'Regularization & leave workflow',
                'Manual log adjustments with audit trail',
                '1-click Excel & PDF report exports',
            ],
        },
        {
            n: 'Admin Hub',
            i: <Monitor size={16} />,
            t: 'Central Management Workspace',
            d: 'Run multi-department operations from a clean interface built for HR teams, managers, and platform owners.',
            f: [
                '1-click out-of-location approvals',
                'Bulk employee CSV import & device reset',
                'Holiday & broadcast management',
                'Unified multi-tenant company support',
            ],
        },
    ];

    return (
        <div className="w-full min-h-screen bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col font-sans overflow-x-hidden relative">
            <AmbientBackground />

            {/* Sticky Glass Navbar */}
            <nav className="sticky top-0 left-0 w-full bg-white/85 dark:bg-slate-950/85 backdrop-blur-lg border-b border-slate-200/80 dark:border-white/[0.08] z-[100]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
                    <button
                        type="button"
                        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                        className="flex items-center gap-2.5 cursor-pointer"
                    >
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 p-1.5 flex items-center justify-center">
                            <img src="/logo.png" alt="TwishhSync" className="w-full h-full object-contain" />
                        </div>
                        <span className="text-lg font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
                            Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                        </span>
                    </button>

                    <div className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
                        <button
                            type="button"
                            onClick={() => document.getElementById('features-section')?.scrollIntoView({ behavior: 'smooth' })}
                            className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                            Features
                        </button>
                        <button
                            type="button"
                            onClick={() => document.getElementById('solutions-section')?.scrollIntoView({ behavior: 'smooth' })}
                            className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                            Solutions
                        </button>
                        <button
                            type="button"
                            onClick={onLogin}
                            className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                        >
                            Sign in
                        </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                        {!isStandalone && (
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={handleDirectInstall}
                                className="hidden sm:inline-flex"
                            >
                                <Zap size={14} className="text-amber-500" />
                                Get App
                            </Button>
                        )}
                        <button
                            type="button"
                            onClick={toggleTheme}
                            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                            className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            {isDark ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} />}
                        </button>
                        <Button size="sm" onClick={scrollToQuickStart} className="hidden sm:inline-flex">
                            Create workspace
                        </Button>
                        <button
                            type="button"
                            onClick={onLogin}
                            className="md:hidden text-xs font-semibold text-indigo-600 dark:text-indigo-400 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15"
                        >
                            Sign in
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowMobileMenu(true)}
                            aria-label="Open menu"
                            className="md:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                            <Menu size={20} />
                        </button>
                    </div>
                </div>

                {/* Mobile Drawer */}
                <AnimatePresence>
                    {showMobileMenu && (
                        <div className="fixed inset-0 z-[200]">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setShowMobileMenu(false)}
                                className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
                            />
                            <motion.div
                                initial={{ x: '100%' }}
                                animate={{ x: 0 }}
                                exit={{ x: '100%' }}
                                transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                                className="absolute top-0 right-0 w-[82%] max-w-xs h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col p-6"
                            >
                                <div className="flex justify-between items-center mb-8">
                                    <span className="font-extrabold font-display text-lg">
                                        Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setShowMobileMenu(false)}
                                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                                    >
                                        <X size={20} />
                                    </button>
                                </div>

                                <div className="flex flex-col gap-3 flex-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowMobileMenu(false);
                                            document.getElementById('features-section')?.scrollIntoView({ behavior: 'smooth' });
                                        }}
                                        className="text-left px-3 py-3 rounded-xl text-base font-semibold hover:bg-slate-100 dark:hover:bg-white/5"
                                    >
                                        Features
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowMobileMenu(false);
                                            document.getElementById('solutions-section')?.scrollIntoView({ behavior: 'smooth' });
                                        }}
                                        className="text-left px-3 py-3 rounded-xl text-base font-semibold hover:bg-slate-100 dark:hover:bg-white/5"
                                    >
                                        Solutions
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowMobileMenu(false);
                                            onLogin();
                                        }}
                                        className="text-left px-3 py-3 rounded-xl text-base font-semibold hover:bg-slate-100 dark:hover:bg-white/5"
                                    >
                                        Sign in to Portal
                                    </button>
                                    {!isStandalone && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowMobileMenu(false);
                                                handleDirectInstall();
                                            }}
                                            className="text-left px-3 py-3 rounded-xl text-base font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 flex items-center gap-2"
                                        >
                                            <Zap size={17} /> Install App
                                        </button>
                                    )}
                                </div>

                                <Button
                                    size="lg"
                                    onClick={() => {
                                        setShowMobileMenu(false);
                                        scrollToQuickStart();
                                    }}
                                    className="w-full"
                                >
                                    Create Workspace
                                </Button>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>
            </nav>

            {/* Hero + Quick Start Provisioning */}
            <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55 }}
                        className="lg:col-span-6 space-y-6"
                    >
                        <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/25">
                            <ShieldCheck size={14} /> Enterprise Geofencing & Passkey Attendance
                        </span>

                        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white leading-[1.08]">
                            Master your workforce{' '}
                            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-indigo-400 dark:to-violet-400 bg-clip-text text-transparent">
                                attendance data.
                            </span>
                        </h1>

                        <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                            Eliminate manual errors, prevent buddy punching, and monitor multi-branch attendance in real time with GPS boundaries, FIDO2 biometrics, and offline sync.
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                            <Button size="lg" onClick={scrollToQuickStart}>
                                Create workspace <ChevronRight size={17} />
                            </Button>
                            <Button size="lg" variant="secondary" onClick={onLogin}>
                                Sign in to portal
                            </Button>
                            {!isStandalone && (
                                <Button size="lg" variant="ghost" onClick={handleDirectInstall}>
                                    <Zap size={16} className="text-amber-500" />
                                    Install PWA
                                </Button>
                            )}
                        </div>
                    </motion.div>

                    {/* Quick Start Company Signup Card */}
                    <motion.div
                        id="quick-start-card"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.55, delay: 0.1 }}
                        className="lg:col-span-6"
                    >
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-xl overflow-hidden">
                            <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-violet-500 to-emerald-500" />
                            <div className="p-6 sm:p-8">
                                <div className="mb-6">
                                    <h2 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
                                        Quick Start
                                    </h2>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                                        Provision a new company workspace in seconds.
                                    </p>
                                </div>

                                <form
                                    className="space-y-4"
                                    onSubmit={async (e) => {
                                        e.preventDefault();
                                        setIsProvisioning(true);
                                        try {
                                            const formData = new FormData(e.target);
                                            await onSignup({
                                                companyName: formData.get('c'),
                                                adminName: formData.get('a'),
                                                email: formData.get('e'),
                                                password: formData.get('p'),
                                            });
                                            showToast('Workspace provisioned successfully!', 'success');
                                        } catch (error) {
                                            console.error('Provisioning Error:', error);
                                            showToast(
                                                error.response?.data?.error || 'Provisioning failed. Please try again.',
                                                'error'
                                            );
                                        } finally {
                                            setIsProvisioning(false);
                                        }
                                    }}
                                >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                                Company Name
                                            </label>
                                            <div className="relative">
                                                <Building2
                                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                                    size={16}
                                                />
                                                <input
                                                    name="c"
                                                    required
                                                    placeholder="Acme Corp"
                                                    autoComplete="off"
                                                    className="proto-input pl-10"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                                Admin Name
                                            </label>
                                            <div className="relative">
                                                <Users
                                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                                    size={16}
                                                />
                                                <input
                                                    name="a"
                                                    required
                                                    placeholder="Jane Doe"
                                                    autoComplete="off"
                                                    className="proto-input pl-10"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                                Work Email
                                            </label>
                                            <div className="relative">
                                                <Mail
                                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                                    size={16}
                                                />
                                                <input
                                                    name="e"
                                                    type="email"
                                                    required
                                                    placeholder="admin@company.com"
                                                    autoComplete="off"
                                                    className="proto-input pl-10"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                                Password
                                            </label>
                                            <div className="relative">
                                                <Lock
                                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                                    size={16}
                                                />
                                                <input
                                                    name="p"
                                                    type="password"
                                                    required
                                                    placeholder="••••••••"
                                                    autoComplete="new-password"
                                                    className="proto-input pl-10"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-2.5 pt-1">
                                        <input
                                            type="checkbox"
                                            required
                                            className="mt-0.5 w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                                        />
                                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                            I agree to the{' '}
                                            <button
                                                type="button"
                                                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                                                onClick={() =>
                                                    setInfoModal({
                                                        title: 'Terms of Service',
                                                        content: `1. WORKSPACE LICENSE: Organizations are granted a secure license to operate a TwishhSync workspace under these terms.\n\n2. DEVICE RESPONSIBILITY: Admins ensure employees use verified mobile/desktop devices with location permissions enabled.\n\n3. SERVICE AVAILABILITY: TwishhSync maintains 99.9% platform availability with offline check-in queueing for low-connectivity areas.\n\n4. DATA LIFECYCLE: Company deletion removes associated attendance and personnel records safely.`,
                                                    })
                                                }
                                            >
                                                Terms of Service
                                            </button>{' '}
                                            and{' '}
                                            <button
                                                type="button"
                                                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                                                onClick={() =>
                                                    setInfoModal({
                                                        title: 'Privacy Policy',
                                                        content: `1. DATA COLLECTION: TwishhSync captures coordinates only at clock-in/clock-out and binds passkeys using FIDO2 credentials.\n\n2. NO BACKGROUND TRACKING: Location coordinates are requested exclusively during attendance events.\n\n3. BIOMETRIC PRIVACY: Raw biometrics remain on your device hardware; only public cryptographic assertions are verified.\n\n4. COMPLIANCE: Data handling follows modern privacy and enterprise access standards.`,
                                                    })
                                                }
                                            >
                                                Privacy Policy
                                            </button>
                                            .
                                        </p>
                                    </div>

                                    <Button
                                        type="submit"
                                        size="lg"
                                        loading={isProvisioning}
                                        className="w-full"
                                    >
                                        Launch Workspace <ChevronRight size={17} />
                                    </Button>
                                </form>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Stats Strip */}
            <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-16">
                <motion.div
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, margin: '-40px' }}
                    variants={fadeInUp}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-sm p-6 sm:p-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x divide-slate-200 dark:divide-white/10 text-center"
                >
                    {[
                        { val: '99.9%', label: 'Uptime SLA' },
                        { val: '100%', label: 'Passkey Integrity' },
                        { val: '< 2s', label: 'Location Check' },
                        { val: '1-Click', label: 'Excel & PDF Exports' },
                    ].map((s, idx) => (
                        <div key={idx} className="px-3">
                            <div className="text-2xl sm:text-4xl font-extrabold font-display text-indigo-600 dark:text-indigo-400 tabular-nums">
                                {s.val}
                            </div>
                            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wider">
                                {s.label}
                            </div>
                        </div>
                    ))}
                </motion.div>
            </section>

            {/* Interactive GPS Geofence & ROI Simulator */}
            <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
                <div className="text-center max-w-2xl mx-auto mb-12">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        Interactive Sandbox
                    </span>
                    <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Live GPS Geofence & ROI Simulator
                    </h2>
                    <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                        Click inside the radar zone to simulate an employee check-in, and adjust sliders to estimate operational savings.
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                    {/* Geofence Sandbox Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-7 flex flex-col justify-between shadow-sm">
                        <div>
                            <div className="flex items-center justify-between gap-3 mb-2">
                                <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                                    <Navigation className="text-indigo-600 dark:text-indigo-400" size={18} />
                                    Geofence Boundary Tester
                                </h3>
                                <span
                                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                                        isInside
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/25'
                                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25'
                                    }`}
                                >
                                    {isInside ? 'Inside Perimeter' : 'Outside Perimeter'}
                                </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-4">
                                Tap anywhere on the grid to reposition the employee device.
                            </p>

                            <svg
                                width="100%"
                                height="250"
                                className="bg-slate-950 rounded-2xl border border-slate-800 cursor-crosshair overflow-hidden mb-4"
                                onClick={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const x = Math.round(e.clientX - rect.left);
                                    const y = Math.round(e.clientY - rect.top);
                                    setNodeLocation({ x, y });
                                }}
                            >
                                <defs>
                                    <pattern id="sandbox-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                                        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(99,102,241,0.12)" strokeWidth="1" />
                                    </pattern>
                                </defs>
                                <rect width="100%" height="100%" fill="url(#sandbox-grid)" />
                                <circle
                                    cx={cx}
                                    cy={cy}
                                    r="75"
                                    fill={isInside ? 'rgba(16,185,129,0.09)' : 'rgba(244,63,94,0.06)'}
                                    stroke={isInside ? '#10b981' : '#f43f5e'}
                                    strokeWidth="2"
                                    strokeDasharray="5 4"
                                />
                                <text x={cx} y={cy - 8} textAnchor="middle" className="text-[11px] font-bold fill-slate-300">
                                    Office Zone
                                </text>
                                <text x={cx} y={cy + 10} textAnchor="middle" className="text-[10px] fill-slate-400">
                                    75m radius
                                </text>
                                <g transform={`translate(${nodeLocation.x - 12}, ${nodeLocation.y - 24})`} className="pointer-events-none">
                                    <path
                                        d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"
                                        fill={isInside ? '#10b981' : '#f43f5e'}
                                    />
                                </g>
                            </svg>
                        </div>

                        <div className="bg-slate-900 dark:bg-slate-950 border border-slate-800 rounded-2xl p-4 font-mono text-xs text-slate-300 space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5 mb-1.5">
                                <span>Live Telemetry</span>
                                <span className="text-emerald-400 font-semibold">● Connected</span>
                            </div>
                            <p>
                                Position: X={nodeLocation.x}px, Y={nodeLocation.y}px • Distance:{' '}
                                <span className="text-indigo-400 font-semibold">{distance.toFixed(1)}m</span>
                            </p>
                            <p className={isInside ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                                {isInside
                                    ? 'Verified inside office boundary — Check-in allowed'
                                    : 'Outside boundary — Route to Out-of-Location request'}
                            </p>
                        </div>
                    </div>

                    {/* ROI Calculator Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-7 flex flex-col justify-between shadow-sm">
                        <div>
                            <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white flex items-center gap-2 mb-2">
                                <TrendingUp className="text-indigo-600 dark:text-indigo-400" size={18} />
                                Operational Savings Estimator
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6">
                                Estimate time saved and payroll accuracy improvements for your team size.
                            </p>

                            <div className="space-y-5 mb-6">
                                <div>
                                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                                        <span>Team Size</span>
                                        <span className="text-indigo-600 dark:text-indigo-400 font-bold tabular-nums">
                                            {numEmployees} employees
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="5"
                                        max="1000"
                                        value={numEmployees}
                                        onChange={(e) => setNumEmployees(parseInt(e.target.value, 10))}
                                        className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                                        <span>Average Hourly Cost</span>
                                        <span className="text-indigo-600 dark:text-indigo-400 font-bold tabular-nums">
                                            ${hourlyWage}/hr
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="10"
                                        max="120"
                                        value={hourlyWage}
                                        onChange={(e) => setHourlyWage(parseInt(e.target.value, 10))}
                                        className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 rounded-2xl p-4">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Hours Saved / Week
                                    </p>
                                    <p className="mt-1 text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                                        {hoursSavedWeekly} hrs
                                    </p>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 rounded-2xl p-4">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Leakage Prevented / Wk
                                    </p>
                                    <p className="mt-1 text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                                        ${buddyPunchingLeakageStopped.toLocaleString()}
                                    </p>
                                </div>
                            </div>

                            <div className="bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/25 rounded-2xl p-5 text-center">
                                <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                                    Estimated Annual Return
                                </p>
                                <p className="mt-1 text-3xl font-extrabold font-display text-indigo-700 dark:text-indigo-300 tabular-nums">
                                    ${totalAnnualReturn.toLocaleString()}{' '}
                                    <span className="text-sm font-medium text-indigo-600/80 dark:text-indigo-300/80">
                                        / yr
                                    </span>
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Core Benefits Grid */}
            <section className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
                <div className="text-center max-w-2xl mx-auto mb-12">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        Built for Modern Teams
                    </span>
                    <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold font-display text-slate-900 dark:text-white">
                        Why teams choose TwishhSync
                    </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[
                        {
                            t: 'Accurate Check-Ins',
                            d: 'Eliminate buddy punching and verify on-site attendance automatically.',
                            i: <MapPin size={20} />,
                        },
                        {
                            t: 'Lower Admin Overhead',
                            d: 'Cut manual timesheet corrections with structured approval queues.',
                            i: <Monitor size={20} />,
                        },
                        {
                            t: 'Hardware-Bound Security',
                            d: 'FIDO2 passkeys and single-device locks protect every staff account.',
                            i: <ShieldCheck size={20} />,
                        },
                        {
                            t: 'Faster Reporting',
                            d: 'Export clean attendance summaries to Excel or PDF in one click.',
                            i: <Clock size={20} />,
                        },
                        {
                            t: 'Multi-Site Ready',
                            d: 'Configure independent shift schedules and geofences per office.',
                            i: <TrendingUp size={20} />,
                        },
                        {
                            t: 'Complete Audit Trail',
                            d: 'Track check-in locations, regularization approvals, and manual edits.',
                            i: <FileText size={20} />,
                        },
                    ].map((f, i) => (
                        <div
                            key={i}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-all"
                        >
                            <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                                {f.i}
                            </div>
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white mb-1.5">
                                {f.t}
                            </h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.d}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* Feature Showcase Tabs */}
            <section id="features-section" className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
                <div className="bg-slate-900 dark:bg-slate-900/90 border border-slate-800 dark:border-white/10 rounded-3xl p-6 sm:p-10 text-white shadow-xl">
                    <div className="text-center max-w-2xl mx-auto mb-8">
                        <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">
                            Platform Capabilities
                        </span>
                        <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold font-display">
                            Everything needed to track & optimize
                        </h2>
                    </div>

                    <div className="flex flex-wrap justify-center gap-2 mb-8">
                        {featureTabs.map((tab, i) => (
                            <button
                                type="button"
                                key={i}
                                onClick={() => setActiveTab(i)}
                                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                                    activeTab === i
                                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                                }`}
                            >
                                {tab.i}
                                {tab.n}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-slate-950/50 border border-white/10 rounded-2xl p-6 sm:p-8">
                        <div className="lg:col-span-7 space-y-4">
                            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                {featureTabs[activeTab].n}
                            </span>
                            <h3 className="text-2xl sm:text-3xl font-bold font-display">
                                {featureTabs[activeTab].t}
                            </h3>
                            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                                {featureTabs[activeTab].d}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                                {featureTabs[activeTab].f.map((item, idx) => (
                                    <div key={idx} className="flex items-center gap-2.5 text-sm text-slate-200">
                                        <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                                        <span>{item}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="lg:col-span-5 flex flex-col justify-center gap-3 bg-slate-900 border border-white/10 rounded-2xl p-5">
                            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/10 pb-3">
                                <span className="font-semibold text-white">Live Verification Flow</span>
                                <span className="text-emerald-400 font-semibold">● Active</span>
                            </div>
                            {[
                                { label: 'Geofence Match', val: 'Inside 100m perimeter', ok: true },
                                { label: 'Device Identity', val: 'FIDO2 Verified', ok: true },
                                { label: 'Offline Resilience', val: 'Auto-queued & synced', ok: true },
                            ].map((row, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5"
                                >
                                    <span className="text-xs font-medium text-slate-300">{row.label}</span>
                                    <span className="text-xs font-semibold text-emerald-400">{row.val}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Solutions Across Industries */}
            <section id="solutions-section" className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
                <div className="text-center max-w-2xl mx-auto mb-10">
                    <h2 className="text-3xl sm:text-4xl font-extrabold font-display text-slate-900 dark:text-white">
                        Tailored across industries
                    </h2>
                    <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                        Flexible rules for offices, factories, clinics, retail stores, and distributed job sites.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[
                        {
                            t: 'Corporate Offices',
                            i: <Monitor size={20} />,
                            img: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=600&q=80',
                        },
                        {
                            t: 'Manufacturing',
                            i: <Factory size={20} />,
                            img: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=600&q=80',
                        },
                        {
                            t: 'Healthcare',
                            i: <Stethoscope size={20} />,
                            img: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=600&q=80',
                        },
                        {
                            t: 'Education',
                            i: <Users size={20} />,
                            img: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=600&q=80',
                        },
                        {
                            t: 'Retail',
                            i: <PieIcon size={20} />,
                            img: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=80',
                        },
                        {
                            t: 'Construction',
                            i: <MapPin size={20} />,
                            img: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=600&q=80',
                        },
                    ].map((ind, i) => (
                        <div
                            key={i}
                            className="group relative h-60 rounded-2xl overflow-hidden shadow-sm border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-800"
                        >
                            <img
                                src={ind.img}
                                alt={ind.t}
                                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                onError={(e) => {
                                    e.currentTarget.src = `https://ui-avatars.com/api/?name=${ind.t}&background=4F46E5&color=fff&size=512`;
                                }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
                            <div className="absolute bottom-5 left-5 text-white flex items-center gap-3">
                                <div className="w-10 h-10 bg-white/15 backdrop-blur-md rounded-xl flex items-center justify-center border border-white/20">
                                    {ind.i}
                                </div>
                                <h4 className="text-lg font-bold font-display">{ind.t}</h4>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Footer */}
            <footer className="relative z-10 w-full bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-white/10 mt-10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col md:flex-row justify-between items-start gap-8 text-sm">
                    <div className="max-w-xs">
                        <div className="flex items-center gap-2.5 mb-3">
                            <img src="/logo.png" alt="TwishhSync" className="w-8 h-8 object-contain" />
                            <span className="font-extrabold font-display text-lg">
                                Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                            </span>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-xs sm:text-sm">
                            Modern attendance, geofencing, and biometric workforce operations built for multi-site teams.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-8">
                        <div>
                            <h5 className="font-bold text-slate-900 dark:text-white mb-3 text-xs uppercase tracking-wider">
                                Product
                            </h5>
                            <ul className="space-y-2 text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                                <li>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInfoModal({
                                                title: 'About TwishhSync',
                                                content:
                                                    'TwishhSync is a workspace attendance platform combining geofenced verification, FIDO2 biometrics, and real-time analytics.',
                                            })
                                        }
                                        className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                    >
                                        About Us
                                    </button>
                                </li>
                                <li>
                                    <button
                                        type="button"
                                        onClick={() => setShowInstallGuide(true)}
                                        className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                    >
                                        Install App Guide
                                    </button>
                                </li>
                            </ul>
                        </div>

                        <div>
                            <h5 className="font-bold text-slate-900 dark:text-white mb-3 text-xs uppercase tracking-wider">
                                Legal
                            </h5>
                            <ul className="space-y-2 text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                                <li>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInfoModal({
                                                title: 'Privacy Policy',
                                                content:
                                                    '1. EVENT-ONLY GPS: Coordinates are requested exclusively when punching in or out.\n\n2. ON-DEVICE BIOMETRICS: Raw fingerprint/Face ID data never leaves your hardware.',
                                            })
                                        }
                                        className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                    >
                                        Privacy Policy
                                    </button>
                                </li>
                                <li>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInfoModal({
                                                title: 'Terms of Service',
                                                content:
                                                    '1. WORKSPACE LICENSE: Companies manage their staff rosters, office geofences, and approval workflows inside isolated tenants.\n\n2. SECURITY: Administrators hold access to device resets and audit reports.',
                                            })
                                        }
                                        className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                    >
                                        Terms of Service
                                    </button>
                                </li>
                            </ul>
                        </div>

                        <div>
                            <h5 className="font-bold text-slate-900 dark:text-white mb-3 text-xs uppercase tracking-wider">
                                Contact
                            </h5>
                            <ul className="space-y-2 text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                                <li>
                                    <a
                                        href="mailto:twishhworkspace@gmail.com"
                                        className="hover:text-indigo-600 dark:hover:text-indigo-400"
                                    >
                                        twishhworkspace@gmail.com
                                    </a>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </footer>

            {/* Install App Modal */}
            <Modal
                open={showInstallGuide}
                onClose={() => setShowInstallGuide(false)}
                title="Install TwishhSync App"
                subtitle="Add TwishhSync to your home screen for quick check-ins"
                size="sm"
                footer={
                    <>
                        {isInstallable && (
                            <Button
                                onClick={() => {
                                    installPWA();
                                    setShowInstallGuide(false);
                                }}
                            >
                                Install Now
                            </Button>
                        )}
                        <Button variant="secondary" onClick={() => setShowInstallGuide(false)}>
                            Close
                        </Button>
                    </>
                }
            >
                <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                        <strong className="text-slate-900 dark:text-white">iOS (Safari):</strong> Tap the Share button and select <em>Add to Home Screen</em>.
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                        <strong className="text-slate-900 dark:text-white">Android (Chrome):</strong> Open the browser menu and tap <em>Install app</em>.
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                        <strong className="text-slate-900 dark:text-white">Desktop:</strong> Click the install icon in your browser&apos;s address bar.
                    </div>
                </div>
            </Modal>

            {/* Informational Modal */}
            <Modal
                open={Boolean(infoModal)}
                onClose={() => setInfoModal(null)}
                title={infoModal?.title || 'Information'}
                size="sm"
                footer={
                    <Button onClick={() => setInfoModal(null)}>
                        Got it
                    </Button>
                }
            >
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {infoModal?.content}
                </div>
            </Modal>
        </div>
    );
};

export default LandingView;
