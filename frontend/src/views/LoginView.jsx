import React, { useState, useCallback, useEffect } from 'react';
import {
    ShieldCheck,
    ArrowLeft,
    Loader2,
    KeyRound,
    User,
    Fingerprint,
    Eye,
    EyeOff,
    RefreshCw,
    Sun,
    Moon,
    MapPin,
    Lock,
    CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import axios from '../api/axios';
import { startAuthentication } from '@simplewebauthn/browser';
import { Button } from '../components/ui';

const LoginView = ({ onBack, isStandalone }) => {
    const { login, loginWithPasskey, verifyOTP, resendOTP, forgotPassword, resetPasswordWithOTP } = useAuth();
    const { showToast } = useToast();
    const { isDark, toggleTheme } = useTheme();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [showOTP, setShowOTP] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [resending, setResending] = useState(false);
    const [forgotStep, setForgotStep] = useState(null); // null | 'EMAIL' | 'RESET'
    const [resetNewPass, setResetNewPass] = useState('');
    const [loading, setLoading] = useState(false);
    const [passkeyLoading, setPasskeyLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        if (resendCooldown <= 0) return;
        const t = setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
        return () => clearTimeout(t);
    }, [resendCooldown]);

    const handlePasskeyLogin = useCallback(
        async (overrideEmail) => {
            const targetEmail = (typeof overrideEmail === 'string' ? overrideEmail : email)?.trim().toLowerCase();
            if (!targetEmail) {
                showToast('Enter your email or mobile first to sign in with biometrics.', 'error');
                return;
            }
            setPasskeyLoading(true);
            try {
                let localCredParam = '';
                try {
                    const raw = localStorage.getItem('twishh_local_credential_ids');
                    const ids = raw ? JSON.parse(raw) : [];
                    if (Array.isArray(ids) && ids.length > 0) {
                        localCredParam = `&localCredentialIds=${encodeURIComponent(ids.join(','))}`;
                    }
                } catch {
                    // Ignore storage read failure
                }
                const optionsRes = await axios.get(
                    `auth/passkey/login-options?email=${encodeURIComponent(targetEmail)}${localCredParam}`
                );
                const options = optionsRes.data;
                const assertion = await startAuthentication({ optionsJSON: options });
                const authRes = await loginWithPasskey(targetEmail, assertion);
                if (authRes?.status === 'REQUIRE_OTP') {
                    setEmail(targetEmail);
                    setShowOTP(true);
                    setResendCooldown(120);
                    showToast('New device detected. Verification code sent to your email.', 'info');
                } else {
                    showToast('Biometric verification successful', 'success');
                }
            } catch (err) {
                console.error('Passkey Auth Error:', err);
                const errMsg =
                    err?.name === 'NotAllowedError'
                        ? 'No local fingerprint biometric found on this device (or prompt cancelled). Sign in with password and register biometrics in Settings on this device.'
                        : err.response?.data?.error || err.message || 'Biometric login failed.';
                showToast(errMsg, 'error');
            } finally {
                setPasskeyLoading(false);
            }
        },
        [email, loginWithPasskey, showToast]
    );

    useEffect(() => {
        const lastUsername = localStorage.getItem('last_login_username');
        const hasPasskey = localStorage.getItem('has_passkey') === 'true';
        let hasLocalCred = false;
        try {
            const raw = localStorage.getItem('twishh_local_credential_ids');
            const ids = raw ? JSON.parse(raw) : [];
            hasLocalCred = Array.isArray(ids) && ids.length > 0;
        } catch {
            hasLocalCred = false;
        }
        if (lastUsername) setEmail(lastUsername);
        if (hasPasskey && hasLocalCred && lastUsername) {
            const timer = setTimeout(() => {
                handlePasskeyLogin(lastUsername);
            }, 800);
            return () => clearTimeout(timer);
        }
    }, [handlePasskeyLogin]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const data = await login(email, password);
            if (data.status === 'REQUIRE_OTP') {
                setShowOTP(true);
                setResendCooldown(120);
                showToast('Verification code sent to your email.', 'info');
            } else {
                showToast('Signed in successfully', 'success');
            }
        } catch (err) {
            showToast(err.response?.data?.error || 'Invalid credentials', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendCooldown > 0 || resending) return;
        setResending(true);
        try {
            const res = await resendOTP(email);
            setResendCooldown(res?.cooldownSeconds || 120);
            showToast('A new verification code was sent to your email.', 'success');
        } catch (err) {
            const retryAfter = err.response?.data?.retryAfter;
            if (retryAfter) setResendCooldown(retryAfter);
            showToast(err.response?.data?.error || 'Unable to resend verification code.', 'error');
        } finally {
            setResending(false);
        }
    };

    const handleForgotRequest = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await forgotPassword(email);
            showToast(res.message || 'Reset code sent if the account exists.', 'info');
            setOtp('');
            setForgotStep('RESET');
            setResendCooldown(120);
        } catch (err) {
            const retryAfter = err.response?.data?.retryAfter;
            if (retryAfter) setResendCooldown(retryAfter);
            showToast(err.response?.data?.error || 'Unable to send reset code.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleForgotConfirm = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await resetPasswordWithOTP(email, otp, resetNewPass);
            showToast(res.message || 'Password reset complete.', 'success');
            setForgotStep(null);
            setOtp('');
            setResetNewPass('');
        } catch (err) {
            showToast(err.response?.data?.error || 'Password reset failed.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleOTPVerify = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await verifyOTP(email, otp);
            showToast('Device authorized successfully', 'success');
        } catch (err) {
            showToast(err.response?.data?.error || 'Invalid verification code', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col justify-between p-4 sm:p-6 relative overflow-hidden">
            {/* Subtle background gradient */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute -top-32 -left-24 w-96 h-96 bg-indigo-500/10 blur-[120px] rounded-full" />
                <div className="absolute -bottom-32 -right-24 w-96 h-96 bg-violet-500/10 blur-[120px] rounded-full" />
            </div>

            {/* Top Bar */}
            <div className="relative z-10 w-full max-w-5xl mx-auto flex items-center justify-between">
                {!isStandalone ? (
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-white/10 transition-all cursor-pointer"
                    >
                        <ArrowLeft size={16} /> Back to home
                    </button>
                ) : (
                    <div className="flex items-center gap-2.5">
                        <img src="/logo.png" alt="TwishhSync" className="w-8 h-8 object-contain" />
                        <span className="font-bold font-display text-base">
                            Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                        </span>
                    </div>
                )}

                <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm transition-colors cursor-pointer"
                >
                    {isDark ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} />}
                </button>
            </div>

            {/* Main Centered Container */}
            <div className="relative z-10 w-full max-w-4xl mx-auto my-8">
                {forgotStep ? (
                    <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-xl p-6 sm:p-8">
                        <button
                            type="button"
                            onClick={() => {
                                setForgotStep(null);
                                setOtp('');
                                setResetNewPass('');
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white mb-6 cursor-pointer"
                        >
                            <ArrowLeft size={14} /> Back to sign in
                        </button>

                        <div className="flex flex-col items-center text-center mb-6">
                            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                                <KeyRound size={24} />
                            </div>
                            <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                                Reset Password
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                                {forgotStep === 'EMAIL'
                                    ? 'Receive a 6-digit recovery code by email'
                                    : `Enter the verification code sent to ${email}`}
                            </p>
                        </div>

                        {forgotStep === 'EMAIL' ? (
                            <form onSubmit={handleForgotRequest} className="space-y-4">
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                        Email or Mobile Number
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="you@company.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                        autoFocus
                                        className="proto-input"
                                    />
                                </div>
                                <Button type="submit" loading={loading} className="w-full" size="lg">
                                    Send reset code
                                </Button>
                            </form>
                        ) : (
                            <form onSubmit={handleForgotConfirm} className="space-y-4">
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                        6-Digit Reset Code
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        pattern="\d{6}"
                                        placeholder="000000"
                                        value={otp}
                                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                        required
                                        maxLength={6}
                                        autoFocus
                                        className="proto-input text-center font-mono tracking-[0.5em] text-lg font-bold"
                                        autoComplete="one-time-code"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                        New Password
                                    </label>
                                    <input
                                        type="password"
                                        placeholder="Minimum 6 characters"
                                        value={resetNewPass}
                                        onChange={(e) => setResetNewPass(e.target.value)}
                                        required
                                        minLength={6}
                                        autoComplete="new-password"
                                        className="proto-input"
                                    />
                                </div>
                                <Button type="submit" loading={loading} className="w-full" size="lg">
                                    Update password
                                </Button>
                            </form>
                        )}
                    </div>
                ) : showOTP ? (
                    <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-xl p-6 sm:p-8">
                        <button
                            type="button"
                            onClick={() => {
                                setShowOTP(false);
                                setOtp('');
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white mb-6 cursor-pointer"
                        >
                            <ArrowLeft size={14} /> Change account
                        </button>

                        <div className="flex flex-col items-center text-center mb-6">
                            <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                                <ShieldCheck size={28} />
                            </div>
                            <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                                Verify Your Device
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                                Enter the 6-digit verification code sent to <span className="font-semibold text-slate-700 dark:text-slate-200">{email}</span>
                            </p>
                        </div>

                        <form onSubmit={handleOTPVerify} className="space-y-5">
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Verification Code
                                </label>
                                <input
                                    name="otp"
                                    type="text"
                                    inputMode="numeric"
                                    pattern="\d{6}"
                                    placeholder="000000"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                    required
                                    maxLength={6}
                                    autoFocus
                                    className="proto-input text-center font-mono tracking-[0.55em] text-xl font-bold"
                                    autoComplete="one-time-code"
                                />
                            </div>
                            <Button type="submit" loading={loading} className="w-full" size="lg">
                                Verify & Continue
                            </Button>
                        </form>

                        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-white/10 flex justify-center">
                            <button
                                type="button"
                                onClick={handleResendOtp}
                                disabled={resendCooldown > 0 || resending}
                                className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer"
                            >
                                <RefreshCw size={13} className={resending ? 'animate-spin' : ''} />
                                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend verification code'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
                        {/* Left Highlight Panel (Desktop) */}
                        <div className="hidden md:flex md:col-span-5 bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-700 text-white p-8 flex-col justify-between relative overflow-hidden">
                            <div className="absolute -bottom-16 -right-16 w-56 h-56 bg-white/10 rounded-full blur-2xl" />
                            <div>
                                <div className="flex items-center gap-2.5 mb-8">
                                    <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm p-1.5 flex items-center justify-center">
                                        <img src="/logo.png" alt="TwishhSync" className="w-full h-full object-contain" />
                                    </div>
                                    <span className="text-lg font-extrabold font-display tracking-tight">
                                        TwishhSync
                                    </span>
                                </div>

                                <h2 className="text-2xl font-bold font-display leading-snug">
                                    Verified workforce attendance, wherever teams work.
                                </h2>
                                <p className="mt-3 text-sm text-indigo-100/90 leading-relaxed">
                                    Geofenced check-ins, FIDO2 passkeys, and real-time roster visibility unified in one workspace.
                                </p>
                            </div>

                            <div className="space-y-3 pt-8 border-t border-white/15 text-xs text-indigo-50">
                                <div className="flex items-center gap-2.5">
                                    <MapPin size={15} className="text-indigo-200 shrink-0" />
                                    <span>Precise GPS boundary verification</span>
                                </div>
                                <div className="flex items-center gap-2.5">
                                    <Lock size={15} className="text-indigo-200 shrink-0" />
                                    <span>Hardware-bound passkeys & device lock</span>
                                </div>
                                <div className="flex items-center gap-2.5">
                                    <CheckCircle2 size={15} className="text-indigo-200 shrink-0" />
                                    <span>Offline punch queueing with auto-sync</span>
                                </div>
                            </div>
                        </div>

                        {/* Right Sign In Form */}
                        <div className="md:col-span-7 p-6 sm:p-8 lg:p-10">
                            <div className="md:hidden flex items-center gap-2.5 mb-6">
                                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 p-1.5 flex items-center justify-center">
                                    <img src="/logo.png" alt="TwishhSync" className="w-full h-full object-contain" />
                                </div>
                                <span className="text-lg font-extrabold font-display text-slate-900 dark:text-white">
                                    Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                                </span>
                            </div>

                            <div className="mb-6">
                                <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
                                    {isStandalone ? 'Employee Portal' : 'Sign in to TwishhSync'}
                                </h1>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                                    Enter your credentials or use a registered passkey.
                                </p>
                            </div>

                            <form onSubmit={handleLogin} className="space-y-4">
                                <div>
                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                        Email or Mobile Number
                                    </label>
                                    <div className="relative">
                                        <input
                                            name="e"
                                            type="text"
                                            placeholder="name@company.com or mobile"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            required
                                            autoComplete="username"
                                            className="proto-input pr-10"
                                        />
                                        <User
                                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                            size={16}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                            Password
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setForgotStep('EMAIL')}
                                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                        >
                                            Forgot password?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <input
                                            name="p"
                                            type={showPassword ? 'text' : 'password'}
                                            placeholder="••••••••"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            required
                                            autoComplete="current-password"
                                            className="proto-input pr-11"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                                            title={showPassword ? 'Hide password' : 'Show password'}
                                        >
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="pt-2 space-y-2.5">
                                    <Button
                                        type="submit"
                                        loading={loading}
                                        disabled={passkeyLoading}
                                        className="w-full"
                                        size="lg"
                                    >
                                        Sign in
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={handlePasskeyLogin}
                                        loading={passkeyLoading}
                                        disabled={loading}
                                        className="w-full"
                                        size="lg"
                                    >
                                        <Fingerprint size={18} className="text-emerald-600 dark:text-emerald-400" />
                                        Sign in with Fingerprint / Biometric
                                    </Button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>

            <div className="relative z-10 text-center text-xs text-slate-400 dark:text-slate-500">
                Protected by encrypted session tokens & spatial geofencing
            </div>
        </div>
    );
};

export default LoginView;
