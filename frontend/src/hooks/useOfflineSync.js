import { useEffect, useCallback, useRef } from 'react';
import { offlineStore } from '../utils/offlineStore';
import axios from '../api/axios';
import { useToast } from '../context/ToastContext';

export const useOfflineSync = (onSyncComplete) => {
    const { showToast } = useToast();
    const isSyncingRef = useRef(false);

    const syncPendingPunches = useCallback(async () => {
        if (isSyncingRef.current) return;
        const queue = await offlineStore.getPendingPunches();
        if (queue.length === 0) return;

        isSyncingRef.current = true;
        try {
            showToast(`Syncing ${queue.length} pending records...`, "info");

            for (const item of queue) {
                try {
                    const endpoint = item.type === 'check-in' ? 'attendance/check-in' :
                                    item.type === 'check-out' ? 'attendance/check-out' :
                                    'out-location/submit';

                    await axios.post(endpoint, {
                        ...item.payload,
                        offlineTimestamp: item.timestamp
                    });

                    await offlineStore.deletePendingPunch(item.id);
                } catch (err) {
                    const status = err.response?.status;
                    if (status >= 400 && status < 500 && status !== 401 && status !== 429) {
                        // Drop deterministic validation/duplicate rejection so it doesn't wedge the queue
                        console.warn('Evicting unrecoverable queued item:', item.id, err.response?.data);
                        await offlineStore.deletePendingPunch(item.id);
                        showToast(err.response?.data?.error || 'Skipped outdated offline record.', 'warning');
                        continue;
                    }
                    console.error("Failed to sync item:", item, err);
                    break;
                }
            }

            const remaining = await offlineStore.getPendingPunches();
            if (remaining.length === 0) {
                showToast("Offline data successfully synchronized.", "success");
            }
            if (onSyncComplete) {
                onSyncComplete();
            }
        } finally {
            isSyncingRef.current = false;
        }
    }, [showToast, onSyncComplete]);

    useEffect(() => {
        const handleOnline = () => {
            console.log("Network restored. Triggering sync...");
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
