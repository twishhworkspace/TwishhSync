import { useEffect, useCallback, useRef } from 'react';
import { offlineStore } from '../utils/offlineStore';
import axios from '../api/axios';
import { useToast } from '../context/ToastContext';

let activeSyncPromise = null;

/**
 * Synchronizes queued offline attendance/out-location items one by one,
 * recording per-item status and retry errors directly in IndexedDB.
 * Uses a module-level lock so concurrent hook mounts/buttons share one sync run.
 */
export async function runOfflineQueueSync({ showToast } = {}) {
    if (activeSyncPromise) {
        return activeSyncPromise;
    }

    activeSyncPromise = (async () => {
        const queue = await offlineStore.getPendingPunches();
        if (queue.length === 0) {
            return { synced: 0, evicted: 0, failed: 0, remaining: [] };
        }

        let synced = 0;
        let evicted = 0;
        let failed = 0;

        for (const item of queue) {
            try {
                await offlineStore.updatePendingPunchStatus(item.id, {
                    status: 'syncing',
                    lastAttemptAt: new Date().toISOString(),
                });

                const endpoint =
                    item.type === 'check-in'
                        ? 'attendance/check-in'
                        : item.type === 'check-out'
                        ? 'attendance/check-out'
                        : 'out-location/submit';

                await axios.post(endpoint, {
                    ...item.payload,
                    offlineTimestamp: item.timestamp,
                });

                await offlineStore.deletePendingPunch(item.id);
                synced++;
            } catch (err) {
                const status = err.response?.status;
                const errMsg = err.response?.data?.error || err.message || 'Network unavailable';

                if (status >= 400 && status < 500 && status !== 401 && status !== 429) {
                    console.warn('Evicting unrecoverable queued item:', item.id, err.response?.data);
                    await offlineStore.deletePendingPunch(item.id);
                    evicted++;
                    showToast?.(errMsg || 'Skipped outdated offline record.', 'warning');
                    continue;
                }

                await offlineStore.updatePendingPunchStatus(item.id, {
                    status: 'failed',
                    attempts: (item.attempts || 0) + 1,
                    lastError: errMsg,
                    lastAttemptAt: new Date().toISOString(),
                });
                failed++;
            }
        }

        const remaining = await offlineStore.getPendingPunches();
        if (remaining.length === 0 && synced > 0) {
            showToast?.('Offline data successfully synchronized.', 'success');
        } else if (failed > 0) {
            showToast?.(`${failed} queued record${failed > 1 ? 's' : ''} need retry when online.`, 'warning');
        }

        return { synced, evicted, failed, remaining };
    })();

    try {
        return await activeSyncPromise;
    } finally {
        activeSyncPromise = null;
    }
}

export const useOfflineSync = (onSyncComplete) => {
    const { showToast } = useToast();
    const isSyncingRef = useRef(false);

    const syncPendingPunches = useCallback(async () => {
        if (isSyncingRef.current || !navigator.onLine) return null;
        const queue = await offlineStore.getPendingPunches();
        if (queue.length === 0) return null;

        isSyncingRef.current = true;
        try {
            showToast(`Syncing ${queue.length} pending record${queue.length > 1 ? 's' : ''}...`, 'info');
            const result = await runOfflineQueueSync({ showToast });
            onSyncComplete?.(result);
            return result;
        } finally {
            isSyncingRef.current = false;
        }
    }, [showToast, onSyncComplete]);

    useEffect(() => {
        const handleOnline = () => {
            syncPendingPunches();
        };

        window.addEventListener('online', handleOnline);
        if (navigator.onLine) {
            syncPendingPunches();
        }

        return () => window.removeEventListener('online', handleOnline);
    }, [syncPendingPunches]);

    return { syncPendingPunches };
};
