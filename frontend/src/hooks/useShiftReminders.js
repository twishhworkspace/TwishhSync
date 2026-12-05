import { useEffect } from 'react';
import axios from '../api/axios';

const REMINDER_PREF_KEY = 'twishhsync-shift-reminders';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getShiftRemindersEnabled() {
    try {
        return localStorage.getItem(REMINDER_PREF_KEY) === 'true';
    } catch {
        return false;
    }
}

export function setShiftRemindersEnabled(enabled) {
    try {
        localStorage.setItem(REMINDER_PREF_KEY, enabled ? 'true' : 'false');
        window.dispatchEvent(new CustomEvent('twishh-shift-reminder-pref-changed'));
    } catch {
        // Ignore storage restrictions
    }
}

export async function dispatchShiftBrowserNotification({ title, body, tag }) {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return { ok: false, reason: 'unsupported' };
    }
    if (Notification.permission !== 'granted') {
        return { ok: false, reason: Notification.permission };
    }

    try {
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready.catch(() => null);
            if (reg?.showNotification) {
                await reg.showNotification(title, {
                    body,
                    tag: tag || 'twishhsync-shift-reminder',
                    icon: '/pwa-192x192.png',
                    badge: '/pwa-192x192.png',
                    renotify: true,
                });
                return { ok: true };
            }
        }
        new Notification(title, {
            body,
            tag: tag || 'twishhsync-shift-reminder',
            icon: '/pwa-192x192.png',
        });
        return { ok: true };
    } catch (err) {
        return { ok: false, reason: err.message };
    }
}

function getISTShiftTimestamps(startHHMM = '09:00', endHHMM = '18:00', referenceMs = Date.now()) {
    const [sh, sm] = String(startHHMM).split(':').map(Number);
    const [eh, em] = String(endHHMM).split(':').map(Number);

    const istRef = new Date(referenceMs + IST_OFFSET_MS);
    const y = istRef.getUTCFullYear();
    const m = istRef.getUTCMonth();
    const d = istRef.getUTCDate();

    const startUtcMs = Date.UTC(y, m, d, Number.isFinite(sh) ? sh : 9, Number.isFinite(sm) ? sm : 0) - IST_OFFSET_MS;
    let endUtcMs = Date.UTC(y, m, d, Number.isFinite(eh) ? eh : 18, Number.isFinite(em) ? em : 0) - IST_OFFSET_MS;
    if (endUtcMs <= startUtcMs) {
        endUtcMs += 24 * 60 * 60 * 1000;
    }

    const istDateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { startUtcMs, endUtcMs, istDateStr };
}

/**
 * Periodically checks active shift state for employees who enabled browser
 * reminders and notifies 10 minutes before shift end (or 5 mins after shift start).
 */
export function useShiftReminders(user) {
    useEffect(() => {
        if (!user || user.role !== 'EMPLOYEE') return undefined;

        let cancelled = false;

        const evaluate = async () => {
            if (cancelled || !navigator.onLine) return;
            if (!getShiftRemindersEnabled()) return;
            if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

            try {
                const res = await axios.get('attendance/status');
                if (cancelled) return;

                const data = res.data || {};
                const startTime = data.shiftWindow?.startTime || '09:00';
                const endTime = data.shiftWindow?.endTime || '18:00';
                const nowMs = Date.now();
                const refMs = data.checkIn ? new Date(data.checkIn).getTime() : nowMs;
                const { startUtcMs, endUtcMs, istDateStr } = getISTShiftTimestamps(startTime, endTime, refMs);

                const isCheckedIn = Boolean(data.id && !data.checkOut);

                if (isCheckedIn) {
                    const minsLeft = Math.ceil((endUtcMs - nowMs) / 60000);
                    const sentKey = `twishh-reminded-out-${data.id}`;
                    if (minsLeft > 0 && minsLeft <= 10 && !localStorage.getItem(sentKey)) {
                        const result = await dispatchShiftBrowserNotification({
                            title: 'Shift Check-Out Reminder',
                            body: `Your shift ends in ${minsLeft} min (${endTime}). Remember to check out on TwishhSync to avoid a missed checkout strike.`,
                            tag: sentKey,
                        });
                        if (result.ok) localStorage.setItem(sentKey, '1');
                    }
                } else if (!data.id) {
                    const minsSinceStart = Math.floor((nowMs - startUtcMs) / 60000);
                    const sentKey = `twishh-reminded-in-${istDateStr}`;
                    if (minsSinceStart >= 0 && minsSinceStart <= 15 && !localStorage.getItem(sentKey)) {
                        const result = await dispatchShiftBrowserNotification({
                            title: 'Shift Check-In Reminder',
                            body: `Your shift window (${startTime}) has started. Open TwishhSync when inside your office geofence to check in.`,
                            tag: sentKey,
                        });
                        if (result.ok) localStorage.setItem(sentKey, '1');
                    }
                }
            } catch {
                // Silent poll ignore when temporarily disconnected
            }
        };

        evaluate();
        const interval = setInterval(evaluate, 30000);
        const onPrefChange = () => evaluate();
        window.addEventListener('twishh-shift-reminder-pref-changed', onPrefChange);

        return () => {
            cancelled = true;
            clearInterval(interval);
            window.removeEventListener('twishh-shift-reminder-pref-changed', onPrefChange);
        };
    }, [user]);
}
