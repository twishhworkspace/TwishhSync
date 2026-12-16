import { openDB } from 'idb';

const DB_NAME = 'TwishhSync_Offline_DB';
const STORE_NAME = 'pending_punches';
const DEVICE_STORE = 'device_meta';

export const OFFLINE_QUEUE_EVENT = 'twishh-offline-queue-updated';
export const OPEN_OFFLINE_DRAWER_EVENT = 'twishh-open-offline-drawer';

function notifyQueueChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  }
}

const dbPromise = openDB(DB_NAME, 2, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
    }
    if (!db.objectStoreNames.contains(DEVICE_STORE)) {
      db.createObjectStore(DEVICE_STORE);
    }
  },
});

export const offlineStore = {
  async savePendingPunch(punchData) {
    const db = await dbPromise;
    const nowIso = new Date().toISOString();
    const punchDayIst = new Date(nowIso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    if (punchData?.type === 'check-in' || punchData?.type === 'check-out') {
      const existingAll = await db.getAll(STORE_NAME);
      const dup = existingAll.find((item) => {
        if (item.type !== punchData.type || !item.timestamp) return false;
        const itemDayIst = new Date(item.timestamp).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        return itemDayIst === punchDayIst;
      });
      if (dup) {
        return dup.id;
      }
    }

    const id = await db.put(STORE_NAME, {
      ...punchData,
      timestamp: nowIso,
      status: 'pending',
      attempts: 0,
      lastError: null,
      lastAttemptAt: null,
    });
    notifyQueueChange();
    return id;
  },

  async getPendingPunches() {
    const db = await dbPromise;
    return db.getAll(STORE_NAME);
  },

  async updatePendingPunchStatus(id, patch) {
    const db = await dbPromise;
    const existing = await db.get(STORE_NAME, id);
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    await db.put(STORE_NAME, updated);
    notifyQueueChange();
    return updated;
  },

  async deletePendingPunch(id) {
    const db = await dbPromise;
    await db.delete(STORE_NAME, id);
    notifyQueueChange();
  },

  async clearQueue() {
    const db = await dbPromise;
    await db.clear(STORE_NAME);
    notifyQueueChange();
  },

  async getDeviceId() {
    try {
      const db = await dbPromise;
      return await db.get(DEVICE_STORE, 'twishh_device_id');
    } catch {
      return null;
    }
  },

  async setDeviceId(deviceId) {
    try {
      const db = await dbPromise;
      await db.put(DEVICE_STORE, deviceId, 'twishh_device_id');
    } catch {
      // Ignore IDB quota/private browsing failures
    }
  }
};
