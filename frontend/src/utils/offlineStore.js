import { openDB } from 'idb';

const DB_NAME = 'TwishhSync_Offline_DB';
const STORE_NAME = 'pending_punches';
const DEVICE_STORE = 'device_meta';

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
    return db.put(STORE_NAME, {
      ...punchData,
      timestamp: new Date().toISOString()
    });
  },

  async getPendingPunches() {
    const db = await dbPromise;
    return db.getAll(STORE_NAME);
  },

  async deletePendingPunch(id) {
    const db = await dbPromise;
    return db.delete(STORE_NAME, id);
  },

  async clearQueue() {
    const db = await dbPromise;
    return db.clear(STORE_NAME);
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
