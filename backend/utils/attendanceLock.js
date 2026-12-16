const { getAttendanceDayStart, getAttendanceDayEnd, formatISTYMD } = require('./timezone');

const inProcessQueues = new Map();

/**
 * Enforces in-process sequential execution per key AND PostgreSQL Serializable
 * + advisory transaction lock so concurrent requests across workers cannot race
 * when creating/updating same-day attendance rows.
 */
async function withAttendanceLock(prisma, lockKey, fn) {
  const key = String(lockKey || 'attendance:global');
  const prev = inProcessQueues.get(key) || Promise.resolve();

  let releaseCurrent;
  const currentGate = new Promise((resolve) => {
    releaseCurrent = resolve;
  });
  const chained = prev.catch(() => {}).then(() => currentGate);
  inProcessQueues.set(key, chained);

  await prev.catch(() => {});

  try {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await prisma.$transaction(
          async (tx) => {
            if (typeof tx.$executeRaw === 'function') {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
            }
            return await fn(tx);
          },
          { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 }
        );
      } catch (err) {
        const isSerializationConflict = err && (err.code === 'P2034' || err.code === '40001');
        if (isSerializationConflict && attempt < maxAttempts) {
          continue;
        }
        throw err;
      }
    }
  } finally {
    releaseCurrent();
    if (inProcessQueues.get(key) === chained) {
      inProcessQueues.delete(key);
    }
  }
}

function getAttendanceLockKey(userId, refDate) {
  const dayStart = getAttendanceDayStart(refDate || new Date());
  return `att:${userId}:${formatISTYMD(dayStart)}`;
}

async function findSameDayAttendance(tx, userId, refDate, excludeId = null) {
  const dayStart = getAttendanceDayStart(refDate);
  const dayEnd = getAttendanceDayEnd(refDate);
  return tx.attendance.findFirst({
    where: {
      userId,
      checkIn: { gte: dayStart, lt: dayEnd },
      ...(excludeId ? { id: { not: excludeId } } : {})
    },
    orderBy: { checkIn: 'asc' }
  });
}

module.exports = {
  withAttendanceLock,
  getAttendanceLockKey,
  findSameDayAttendance
};
