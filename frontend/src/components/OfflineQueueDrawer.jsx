import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Trash2, WifiOff, Wifi, AlertCircle, Clock, MapPin } from 'lucide-react';
import { offlineStore, OFFLINE_QUEUE_EVENT } from '../utils/offlineStore';
import { runOfflineQueueSync } from '../hooks/useOfflineSync';
import { useToast } from '../context/ToastContext';
import { Button, Modal, StatusBadge, ConfirmDialog } from './ui';

/**
 * Interactive Offline Queue Status Drawer allowing field staff to inspect
 * pending/failed offline punches saved in IndexedDB and manually trigger Sync Now.
 */
const OfflineQueueDrawer = ({ open, onClose, onQueueSynced }) => {
    const { showToast } = useToast();
    const [items, setItems] = useState([]);
    const [syncing, setSyncing] = useState(false);
    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [pendingConfirm, setPendingConfirm] = useState(null);

    const loadQueue = useCallback(async () => {
        try {
            const list = await offlineStore.getPendingPunches();
            setItems(Array.isArray(list) ? list : []);
        } catch (err) {
            console.error('Failed to read offline queue:', err);
        }
    }, []);

    useEffect(() => {
        loadQueue();
        const handleQueueChange = () => loadQueue();
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);

        window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [loadQueue]);

    useEffect(() => {
        if (open) loadQueue();
    }, [open, loadQueue]);

    const handleSyncNow = async () => {
        if (!navigator.onLine) {
            showToast('Device is offline. Connect to the internet to sync.', 'warning');
            return;
        }
        setSyncing(true);
        try {
            const res = await runOfflineQueueSync({ showToast });
            await loadQueue();
            onQueueSynced?.(res);
        } finally {
            setSyncing(false);
        }
    };

    const statusBadge = (itemStatus) => {
        if (itemStatus === 'syncing') return <StatusBadge tone="brand">Syncing...</StatusBadge>;
        if (itemStatus === 'failed') return <StatusBadge tone="danger">Retry Needed</StatusBadge>;
        return <StatusBadge tone="neutral">Queued</StatusBadge>;
    };

    return (
        <>
            <Modal
                open={open}
                onClose={onClose}
                title="Offline Sync Queue"
                subtitle="Inspect punches stored on this device and trigger manual sync"
                size="sm"
                footer={
                    <>
                        <Button
                            variant="danger-soft"
                            size="sm"
                            disabled={items.length === 0 || syncing}
                            onClick={() => setPendingConfirm({ type: 'clear-all' })}
                        >
                            <Trash2 size={14} /> Clear
                        </Button>
                        <Button
                            size="sm"
                            loading={syncing}
                            disabled={items.length === 0}
                            onClick={handleSyncNow}
                        >
                            <RefreshCw size={14} /> Sync Now
                        </Button>
                    </>
                }
            >
                <div className="space-y-3">
                    <div
                        className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                            isOnline
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-300'
                                : 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-300'
                        }`}
                    >
                        <span className="flex items-center gap-2">
                            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
                            {isOnline ? 'Connection Online — Ready to sync' : 'Offline — Records saved locally'}
                        </span>
                        <span className="font-mono">{items.length} queued</span>
                    </div>

                    {items.length === 0 ? (
                        <div className="py-10 text-center space-y-1.5">
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                All Caught Up
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                No pending offline attendance records stored on this device.
                            </p>
                        </div>
                    ) : (
                        items.map((item) => (
                            <div
                                key={item.id}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 space-y-2"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <StatusBadge
                                            tone={
                                                item.type === 'check-in'
                                                    ? 'success'
                                                    : item.type === 'check-out'
                                                    ? 'danger'
                                                    : 'warning'
                                            }
                                        >
                                            {item.type}
                                        </StatusBadge>
                                        {statusBadge(item.status)}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setPendingConfirm({ type: 'delete-item', id: item.id })}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                        title="Remove queued item"
                                        aria-label="Remove queued item"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    <span className="inline-flex items-center gap-1">
                                        <Clock size={11} />
                                        {new Date(item.timestamp).toLocaleString()}
                                    </span>
                                    {item.payload?.location && (
                                        <span className="inline-flex items-center gap-1 truncate max-w-full">
                                            <MapPin size={11} />
                                            {item.payload.location}
                                        </span>
                                    )}
                                </div>

                                {item.payload?.reason && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                                        {item.payload.reason}
                                    </p>
                                )}

                                {item.lastError && (
                                    <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/20 text-[11px] text-rose-700 dark:text-rose-300">
                                        <AlertCircle size={12} className="shrink-0 mt-0.5" />
                                        <span>
                                            {item.lastError}
                                            {item.attempts > 1 ? ` (${item.attempts} attempts)` : ''}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </Modal>

            <ConfirmDialog
                open={Boolean(pendingConfirm)}
                onClose={() => setPendingConfirm(null)}
                title={pendingConfirm?.type === 'clear-all' ? 'Clear Offline Queue?' : 'Remove Queued Punch?'}
                message={
                    pendingConfirm?.type === 'clear-all'
                        ? 'All unsynced offline punches on this device will be permanently removed.'
                        : 'This offline punch entry will be removed from the device queue.'
                }
                confirmLabel="Delete"
                onConfirm={async () => {
                    if (pendingConfirm.type === 'clear-all') {
                        await offlineStore.clearQueue();
                        showToast('Offline queue cleared.', 'success');
                    } else {
                        await offlineStore.deletePendingPunch(pendingConfirm.id);
                        showToast('Queued item removed.', 'info');
                    }
                    setPendingConfirm(null);
                    loadQueue();
                }}
            />
        </>
    );
};

export default OfflineQueueDrawer;
