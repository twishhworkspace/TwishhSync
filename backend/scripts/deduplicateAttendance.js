/**
 * Deduplicate same-day per-employee Attendance records in TwishhSync.
 * Usage:
 *   node scripts/deduplicateAttendance.js           # Dry run (shows duplicate groups)
 *   node scripts/deduplicateAttendance.js --apply   # Deletes duplicate rows, keeping the best canonical row per (userId, day)
 */
try {
  require('dotenv').config();
} catch (_) {}

const prisma = require('../db');
const { getAttendanceDayStart, formatISTYMD } = require('../utils/timezone');

function scoreAttendanceRecord(row) {
  let score = 0;
  const notes = String(row.notes || '');
  const isSystemPlaceholder = notes.startsWith('SYSTEM_GEN:');

  if (!isSystemPlaceholder) score += 100;
  if (row.checkOut && !row.isAutoCheckout) score += 50;
  else if (row.checkOut === null && !isSystemPlaceholder) score += 30;
  else if (row.isAutoCheckout) score += 10;

  if (row.status === 'PRESENT') score += 20;
  else if (row.status === 'LATE') score += 15;
  else if (row.status === 'LEAVE' || row.status === 'HOLIDAY' || row.status === 'WEEKLY_OFF') score += 5;

  return score;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const allLogs = await prisma.attendance.findMany({
    orderBy: [{ checkIn: 'asc' }, { createdAt: 'asc' }],
    include: { user: { select: { name: true, email: true } } }
  });

  const groups = new Map();
  for (const log of allLogs) {
    const dayStart = getAttendanceDayStart(log.checkIn);
    const dayKey = formatISTYMD(dayStart);
    const groupKey = `${log.userId}::${dayKey}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(log);
  }

  const duplicateGroups = [];
  const idsToDelete = [];

  for (const [groupKey, rows] of groups.entries()) {
    if (rows.length <= 1) continue;
    const sorted = [...rows].sort((a, b) => {
      const diff = scoreAttendanceRecord(b) - scoreAttendanceRecord(a);
      if (diff !== 0) return diff;
      return new Date(a.checkIn) - new Date(b.checkIn);
    });
    const keeper = sorted[0];
    const extras = sorted.slice(1);
    duplicateGroups.push({
      groupKey,
      employee: keeper.user?.email || keeper.userId,
      totalRows: rows.length,
      keptId: keeper.id,
      keptStatus: keeper.status,
      deleteIds: extras.map((e) => e.id)
    });
    extras.forEach((e) => idsToDelete.push(e.id));
  }

  console.log(`Scanned ${allLogs.length} attendance rows across ${groups.size} (user, day) groups.`);
  console.log(`Found ${duplicateGroups.length} duplicate group(s) with ${idsToDelete.length} redundant row(s).`);

  for (const g of duplicateGroups) {
    console.log(` - ${g.groupKey} (${g.employee}): ${g.totalRows} rows -> keeping ${g.keptId} [${g.keptStatus}], removing ${g.deleteIds.length}`);
  }

  if (!apply) {
    console.log('\nDry run complete. Re-run with --apply to delete redundant rows.');
    return;
  }

  if (idsToDelete.length === 0) {
    console.log('\nNo duplicate attendance rows to delete.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    const res = await tx.attendance.deleteMany({
      where: { id: { in: idsToDelete } }
    });
    console.log(`\nDeleted ${res.count} duplicate attendance row(s).`);
  });
}

main()
  .catch((err) => {
    console.error('Deduplication failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
