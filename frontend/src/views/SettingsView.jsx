import React, { useEffect, useState } from 'react';
import axios from '../api/axios';
import { Fingerprint, ShieldCheck, Building2, UserCog, Laptop, CheckCircle2, BellRing } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { startRegistration } from '@simplewebauthn/browser';
import { Button, Card, StatusBadge, ConfirmDialog } from '../components/ui';
import {
    getShiftRemindersEnabled,
    setShiftRemindersEnabled,
    dispatchShiftBrowserNotification,
} from '../hooks/useShiftReminders';

const SettingsView = () => {
    const { user, refreshUser } = useAuth();
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [company, setCompany] = useState(null);
    const [companyLoading, setCompanyLoading] = useState(false);
    const [registeringPasskey, setRegisteringPasskey] = useState(false);
    const [clearingPasskey, setClearingPasskey] = useState(false);
    const [confirmClearPasskeys, setConfirmClearPasskeys] = useState(false);
    const [remindersEnabled, setRemindersEnabled] = useState(() => getShiftRemindersEnabled());
    const [notifPermission, setNotifPermission] = useState(() =>
        typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
    );

    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN' || user?.role === 'SUPER_ADMIN';
    const hasPasskey = user?.authenticators && user.authenticators.length > 0;

    useEffect(() => {
        refreshUser();
    }, [refreshUser]);

    useEffect(() => {
        if (isAdmin) {
            const fetchCompany = async () => {
                setCompanyLoading(true);
                try {
                    const prof = await axios.get('auth/profile');
                    setCompany(prof.data.company);
                } catch (err) {
                    console.error('Company Fetch Failure:', err);
                } finally {
                    setCompanyLoading(false);
                }
            };
            fetchCompany();
        }
    }, [isAdmin]);

    const handleProfileUpdate = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await axios.put('auth/profile', {
                name: e.target.n.value,
                email: e.target.e.value,
                password: e.target.p.value || undefined,
            });
            showToast('Profile updated successfully.', 'success');
            await refreshUser();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to update profile.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleCompanyUpdate = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await axios.put('admin/company', {
                name: e.target.cn.value,
                address: e.target.ca.value,
            });
            showToast('Company details updated.', 'success');
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to update company details.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleRegisterPasskey = async () => {
        if (typeof window === 'undefined' || !window.PublicKeyCredential) {
            showToast('Biometric authentication is not supported in this browser.', 'error');
            return;
        }
        setRegisteringPasskey(true);
        try {
            if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
                const platformAvailable = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
                if (!platformAvailable) {
                    showToast(
                        'No local fingerprint / Windows Hello sensor available on this device. Enable screen lock or biometrics in your device settings.',
                        'warning'
                    );
                    return;
                }
            }

            const optionsRes = await axios.get('auth/passkey/register-options');
            const attestation = await startRegistration({ optionsJSON: optionsRes.data });
            await axios.post('auth/passkey/register-verify', attestation);

            try {
                const raw = localStorage.getItem('twishh_local_credential_ids');
                const ids = raw ? JSON.parse(raw) : [];
                if (attestation?.id && !ids.includes(attestation.id)) {
                    ids.push(attestation.id);
                    localStorage.setItem('twishh_local_credential_ids', JSON.stringify(ids));
                }
            } catch {
                // Ignore storage quota issues
            }

            await refreshUser();
            showToast('Local device fingerprint/biometric registered successfully!', 'success');
        } catch (err) {
            console.error('WebAuthn Registration Error:', err);
            const msg =
                err?.name === 'NotAllowedError'
                    ? 'Biometric prompt was cancelled or no local fingerprint/PIN is set up on this device.'
                    : err.response?.data?.error || err.message || 'Failed to register local biometric.';
            showToast(msg, 'error');
        } finally {
            setRegisteringPasskey(false);
        }
    };

    const handleClearPasskeys = async () => {
        setClearingPasskey(true);
        try {
            await axios.delete('auth/passkey/clear');
            try {
                localStorage.removeItem('twishh_local_credential_ids');
            } catch {
                // Ignore
            }
            await refreshUser();
            setConfirmClearPasskeys(false);
            showToast('All biometric credentials cleared.', 'success');
        } catch (err) {
            showToast(err.response?.data?.error || err.message || 'Failed to clear biometrics.', 'error');
        } finally {
            setClearingPasskey(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto flex flex-col gap-6 pb-8">
            <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                    Account & Security Settings
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Manage your personal details, biometric passkeys, device policy, and organization info
                </p>
            </div>

            {/* Profile Card */}
            <Card>
                <div className="flex items-center gap-3 mb-5">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <UserCog size={20} />
                    </div>
                    <div>
                        <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                            Personal Information
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Update your display name, login email, or password
                        </p>
                    </div>
                </div>

                <form onSubmit={handleProfileUpdate} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Full Name
                            </label>
                            <input name="n" defaultValue={user?.name} required autoComplete="off" className="proto-input" />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Email Address
                            </label>
                            <input
                                name="e"
                                defaultValue={user?.email}
                                required
                                type="email"
                                autoComplete="off"
                                className="proto-input"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            New Password (Optional)
                        </label>
                        <input
                            name="p"
                            type="password"
                            placeholder="Leave blank to keep your current password"
                            minLength={6}
                            className="proto-input"
                        />
                    </div>
                    <div className="flex justify-end pt-1">
                        <Button type="submit" loading={loading}>
                            Save Changes
                        </Button>
                    </div>
                </form>
            </Card>

            {/* Passkeys Card */}
            <Card>
                <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <Fingerprint size={20} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                                Biometric Sign-In (Passkeys)
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Use Face ID, Touch ID, or Windows Hello for 1-tap login
                            </p>
                        </div>
                    </div>
                    {hasPasskey && (
                        <StatusBadge tone="success" dot>
                            Registered
                        </StatusBadge>
                    )}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                        {hasPasskey && (
                            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 size={14} /> Active passkey linked to this account
                            </p>
                        )}
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                            Register this device&apos;s local fingerprint sensor, Face ID, or Windows Hello PIN for instant one-tap sign-in without cross-device QR prompts.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            variant={hasPasskey ? 'secondary' : 'success'}
                            size="sm"
                            loading={registeringPasskey}
                            disabled={clearingPasskey}
                            onClick={handleRegisterPasskey}
                        >
                            {hasPasskey ? 'Register This Device' : 'Register Fingerprint'}
                        </Button>
                        {hasPasskey && (
                            <Button
                                variant="danger-soft"
                                size="sm"
                                loading={clearingPasskey}
                                disabled={registeringPasskey}
                                onClick={() => setConfirmClearPasskeys(true)}
                            >
                                Remove All
                            </Button>
                        )}
                    </div>
                </div>
            </Card>

            {/* Shift Check-In / Check-Out Browser Reminders (Employees) */}
            {!isAdmin && (
                <Card>
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                                <BellRing size={20} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                                    Shift Check-In / Check-Out Reminders
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Receive a browser notification 10 minutes before shift end if still checked in
                                </p>
                            </div>
                        </div>

                        <StatusBadge
                            tone={
                                notifPermission === 'unsupported' || notifPermission === 'denied'
                                    ? 'danger'
                                    : remindersEnabled && notifPermission === 'granted'
                                    ? 'success'
                                    : 'neutral'
                            }
                            dot
                        >
                            {notifPermission === 'unsupported'
                                ? 'NOT SUPPORTED'
                                : notifPermission === 'denied'
                                ? 'PERMISSION BLOCKED'
                                : remindersEnabled && notifPermission === 'granted'
                                ? 'REMINDERS ACTIVE'
                                : 'DISABLED'}
                        </StatusBadge>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                            Optional PWA alert to help prevent missed check-out strikes and remind you when your shift window begins.
                        </p>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                                size="sm"
                                variant={remindersEnabled ? 'secondary' : 'primary'}
                                disabled={notifPermission === 'unsupported'}
                                onClick={async () => {
                                    if (remindersEnabled) {
                                        setShiftRemindersEnabled(false);
                                        setRemindersEnabled(false);
                                        showToast('Shift reminders turned off.', 'info');
                                        return;
                                    }
                                    if (typeof Notification === 'undefined') {
                                        showToast('Notifications are unavailable in this browser.', 'error');
                                        return;
                                    }
                                    let perm = Notification.permission;
                                    if (perm === 'default') {
                                        perm = await Notification.requestPermission();
                                    }
                                    setNotifPermission(perm);
                                    if (perm === 'granted') {
                                        setShiftRemindersEnabled(true);
                                        setRemindersEnabled(true);
                                        showToast('Shift check-in/out reminders enabled.', 'success');
                                    } else {
                                        showToast('Allow notifications in your browser settings to enable reminders.', 'warning');
                                    }
                                }}
                            >
                                {remindersEnabled ? 'Turn Off' : 'Enable Reminders'}
                            </Button>

                            {remindersEnabled && notifPermission === 'granted' && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={async () => {
                                        const res = await dispatchShiftBrowserNotification({
                                            title: 'TwishhSync Shift Reminder Test',
                                            body: 'Alerts are configured! You will be notified 10 min before shift end if not checked out.',
                                            tag: 'twishh-reminder-test',
                                        });
                                        if (res.ok) showToast('Test notification sent.', 'success');
                                        else showToast('Could not display browser notification.', 'warning');
                                    }}
                                >
                                    Test Alert
                                </Button>
                            )}
                        </div>
                    </div>
                </Card>
            )}

            {/* Device & Multi-Device Policy Card */}
            <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                            {isAdmin ? <Laptop size={20} /> : <ShieldCheck size={20} />}
                        </div>
                        <div>
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                                {isAdmin ? 'Multi-Device Admin Session' : 'Bound Hardware Device'}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {isAdmin
                                    ? 'Admins can remain signed in across multiple devices'
                                    : 'Single-device session protection with Email OTP verification'}
                            </p>
                        </div>
                    </div>

                    <StatusBadge tone="success" dot>
                        {isAdmin ? 'MULTI-DEVICE ENABLED' : user?.deviceId ? 'DEVICE LOCKED' : 'BOUND ON THIS DEVICE'}
                    </StatusBadge>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10 space-y-2.5">
                    <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {isAdmin ? 'Current Browser / Device ID' : 'Active Bound Device ID'}
                        </p>
                        <p className="font-mono text-xs text-slate-900 dark:text-white break-all mt-0.5">
                            {user?.deviceId || localStorage.getItem('twishh_device_id') || 'Pending First Bind'}
                        </p>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {isAdmin
                            ? 'Admin accounts stay persistently logged in and can access TwishhSync from multiple devices simultaneously without revoking other admin sessions.'
                            : 'Your session remains signed in on this device until you log out or sign in from a new device. Logging in on a new device requires an email OTP and signs out the previous device.'}
                    </p>
                </div>
            </Card>

            {/* Company Config Card (Admins Only) */}
            {isAdmin && (
                <Card>
                    <div className="flex items-center gap-3 mb-5">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                            <Building2 size={20} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                                Company Configuration
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Manage organization name and headquarters address
                            </p>
                        </div>
                    </div>

                    {companyLoading ? (
                        <p className="text-sm text-slate-400 py-6 text-center">Loading company details...</p>
                    ) : (
                        <form onSubmit={handleCompanyUpdate} className="space-y-4">
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Organization Name
                                </label>
                                <input name="cn" defaultValue={company?.name} required autoComplete="off" className="proto-input" />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Company Address
                                </label>
                                <input name="ca" defaultValue={company?.address} required autoComplete="off" className="proto-input" />
                            </div>
                            <div className="flex justify-end pt-1">
                                <Button type="submit" loading={loading}>
                                    Save Organization
                                </Button>
                            </div>
                        </form>
                    )}
                </Card>
            )}

            <ConfirmDialog
                open={confirmClearPasskeys}
                onClose={() => setConfirmClearPasskeys(false)}
                onConfirm={handleClearPasskeys}
                loading={clearingPasskey}
                title="Remove Biometric Passkeys?"
                message="This will remove all registered passkeys from your account until you register a device again."
                confirmLabel="Remove All"
            />
        </div>
    );
};

export default SettingsView;
