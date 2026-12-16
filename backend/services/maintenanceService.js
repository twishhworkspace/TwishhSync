const prisma = require('../db');
const { getAttendanceDayStart, getAttendanceDayEnd, getISTDate, formatISTYMD } = require('../utils/timezone');
const { isWithinRange } = require('../utils/geofencing');
const { withAttendanceLock } = require('../utils/attendanceLock');

let maintenanceRunning = false;

async function performRetentionCleanup() {
  try {
    const fourYearsAgo = new Date();
    fourYearsAgo.setFullYear(fourYearsAgo.getFullYear() - 4);

    const result = await prisma.attendance.deleteMany({
      where: { checkIn: { lt: fourYearsAgo } }
    });

    if (result.count > 0) {
      console.log(`✓ [RETENTION] Purged ${result.count} expired attendance records.`);
    }
  } catch (err) {
    console.error('⨯ [RETENTION] Cleanup Failure:', err);
  }
}

async function performCapacityCleanup() {
  try {
    const sizeResult = await prisma.$queryRaw`SELECT pg_database_size(current_database())::float / (1024 * 1024) as size_mb`;
    const currentSizeMb = Number(sizeResult?.[0]?.size_mb || 0);

    const MAX_SIZE_MB = 450;
    const PURGE_BATCH = 5000;

    if (currentSizeMb > MAX_SIZE_MB) {
      console.log(`⚠️ [CAPACITY] Storage threshold (${currentSizeMb.toFixed(1)}MB) breached. Archiving & reclaiming ${PURGE_BATCH} oldest records.`);

      const oldestRecords = await prisma.attendance.findMany({
        orderBy: { checkIn: 'asc' },
        take: PURGE_BATCH
      });

      if (oldestRecords.length > 0) {
        const ids = oldestRecords.map((r) => r.id);
        const archiveRows = oldestRecords.map((log) => ({
          id: log.id,
          companyId: log.companyId,
          userId: log.userId,
          checkIn: log.checkIn,
          checkOut: log.checkOut,
          checkInLocation: log.checkInLocation,
          checkOutLocation: log.checkOutLocation,
          status: log.status,
          notes: log.notes
        }));

        await prisma.$transaction([
          prisma.archivedAttendance.createMany({ data: archiveRows, skipDuplicates: true }),
          prisma.attendance.deleteMany({ where: { id: { in: ids } } })
        ]);
      }
    }
  } catch (err) {
    console.warn('⨯ [CAPACITY] Metric acquisition skipped.');
  }
}

async function runMaintenanceCycle() {
  if (maintenanceRunning) return;
  maintenanceRunning = true;

  try {
    const now = new Date();
    const concludedDayEnd = getAttendanceDayStart(now);
    const concludedDayStart = new Date(concludedDayEnd.getTime() - 24 * 60 * 60 * 1000);
    const concludedDayYMD = formatISTYMD(concludedDayStart);

    const companies = await prisma.company.findMany({
      where: { status: 'ACTIVE' },
      include: { offices: true }
    });

    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const istConcludedDate = getISTDate(concludedDayStart);
    const concludedDayName = daysOfWeek[istConcludedDate.getUTCDay()];

    for (const company of companies) {
      await withAttendanceLock(
        prisma,
        `maint:${company.id}:${concludedDayYMD}`,
        async (tx) => {
          // 1. Auto-checkout active past-shift sessions
          const activeSessions = await tx.attendance.findMany({
            where: {
              companyId: company.id,
              checkOut: null,
              checkIn: { lt: concludedDayEnd }
            },
            include: { user: true }
          });

          const { getShiftEnd } = require('../utils/timezone');
          const penalizedUserDays = new Set();

          for (const session of activeSessions) {
            const { matchedOffice } = isWithinRange(session.checkInLocation, company.offices);
            const resolvedOffice = matchedOffice || company.offices[0] || { endTime: '20:00' };
            const sessionShiftEnd = getShiftEnd(session.checkIn, resolvedOffice.endTime || '20:00');

            if (now < sessionShiftEnd) {
              continue;
            }

            const user = session.user;
            const dayKey = `${user.id}:${formatISTYMD(getAttendanceDayStart(session.checkIn))}`;
            const alreadyPenalizedDay = penalizedUserDays.has(dayKey);
            penalizedUserDays.add(dayKey);

            const nextForgotCount = alreadyPenalizedDay
              ? user.forgotCheckoutCount
              : user.forgotCheckoutCount + 1;

            let status = session.status;
            let notes = 'Autocheckout';

            if (!alreadyPenalizedDay && nextForgotCount >= 3) {
              status = 'ABSENT';
              notes += ' | SYSTEM_TERMINATION: Missed checkout threshold (3/3) reached. Record penalized.';
            } else {
              notes += ` | COMPLIANCE_WARNING: Automatic handshake termination (${nextForgotCount}/3).`;
            }

            await tx.attendance.update({
              where: { id: session.id },
              data: {
                checkOut: sessionShiftEnd,
                isAutoCheckout: true,
                status,
                notes
              }
            });

            if (!alreadyPenalizedDay) {
              await tx.user.update({
                where: { id: user.id },
                data: { forgotCheckoutCount: nextForgotCount }
              });
              user.forgotCheckoutCount = nextForgotCount;
            }
          }

          // 2. EOD Absent Sweep (batch-loaded, excluding holidays, approved leave, and future hires)
          const [allEmployees, dayAttendance, approvedLeaves, holidays] = await Promise.all([
            tx.user.findMany({
              where: {
                companyId: company.id,
                role: 'EMPLOYEE',
                isActive: true,
                createdAt: { lt: concludedDayEnd }
              },
              select: { id: true, weeklyOff: true }
            }),
            tx.attendance.findMany({
              where: {
                companyId: company.id,
                checkIn: { gte: concludedDayStart, lt: concludedDayEnd }
              },
              select: { userId: true }
            }),
            tx.leaveRequest.findMany({
              where: {
                companyId: company.id,
                status: 'APPROVED',
                startDate: { lte: concludedDayEnd },
                endDate: { gte: concludedDayStart }
              },
              select: { userId: true }
            }),
            tx.companyNotice.findMany({
              where: {
                companyId: company.id,
                type: 'HOLIDAY',
                active: true,
                scheduledDate: { not: null }
              },
              select: { scheduledDate: true }
            })
          ]);

          const isHoliday = holidays.some((h) => h.scheduledDate && formatISTYMD(h.scheduledDate) === concludedDayYMD);
          const attendedSet = new Set(dayAttendance.map((a) => a.userId));
          const leaveSet = new Set(approvedLeaves.map((l) => l.userId));

          const toInsert = [];
          for (const emp of allEmployees) {
            if (attendedSet.has(emp.id)) continue;

            if (isHoliday) {
              toInsert.push({
                userId: emp.id,
                companyId: company.id,
                checkIn: concludedDayStart,
                checkOut: concludedDayStart,
                status: 'HOLIDAY',
                notes: 'SYSTEM_GEN: Scheduled company holiday.'
              });
              continue;
            }

            if (leaveSet.has(emp.id)) {
              toInsert.push({
                userId: emp.id,
                companyId: company.id,
                checkIn: concludedDayStart,
                checkOut: concludedDayStart,
                status: 'LEAVE',
                notes: 'SYSTEM_GEN: Approved leave.'
              });
              continue;
            }

            const isWeeklyOffDay = (emp.weeklyOff || 'Sunday').toLowerCase() === concludedDayName.toLowerCase();
            toInsert.push({
              userId: emp.id,
              companyId: company.id,
              checkIn: concludedDayStart,
              checkOut: concludedDayStart,
              status: isWeeklyOffDay ? 'WEEKLY_OFF' : 'ABSENT',
              notes: isWeeklyOffDay
                ? 'SYSTEM_GEN: Scheduled weekly off day.'
                : 'SYSTEM_GEN: No attendance handshake detected by end of day.'
            });
          }

          if (toInsert.length > 0) {
            await tx.attendance.createMany({ data: toInsert });
          }
        }
      );
    }

    await performRetentionCleanup();
    if (getISTDate(now).getUTCHours() === 0) {
      await performCapacityCleanup();
    }
  } catch (err) {
    console.error('⨯ [MAINTENANCE] Operational Failure:', err);
  } finally {
    maintenanceRunning = false;
  }
}

const startMaintenanceService = () => {
  setInterval(runMaintenanceCycle, 60 * 60 * 1000);
  runMaintenanceCycle();
};

module.exports = { startMaintenanceService, runMaintenanceCycle };
