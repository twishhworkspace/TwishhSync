/**
 * Timezone utilities to align UTC server execution time with IST (Asia/Kolkata, UTC+5.30)
 */

const IST_OFFSET = 5.5 * 60 * 60 * 1000;

/**
 * Get the current time or a specific time shifted so UTC getters reflect IST components.
 */
const getISTDate = (date = new Date()) => {
  return new Date(new Date(date).getTime() + IST_OFFSET);
};

/**
 * Format a Date to YYYY-MM-DD in IST.
 */
const formatISTYMD = (date = new Date()) => {
  const ist = getISTDate(date);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Format a Date to DD/MM/YYYY in IST.
 */
const formatISTDisplayDate = (date) => {
  if (!date) return '--';
  const ist = getISTDate(date);
  if (Number.isNaN(ist.getTime())) return '--';
  const d = String(ist.getUTCDate()).padStart(2, '0');
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const y = ist.getUTCFullYear();
  return `${d}/${m}/${y}`;
};

/**
 * Format a Date to HH:MM:SS (24h) in IST.
 */
const formatISTTime = (date) => {
  if (!date) return '--';
  const ist = getISTDate(date);
  if (Number.isNaN(ist.getTime())) return '--';
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  const ss = String(ist.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
};

/**
 * Get the start of the attendance day (5:00 AM IST) in UTC for a given reference date.
 */
const getAttendanceDayStart = (date = new Date()) => {
  const d = new Date(date);
  const istDate = new Date(d.getTime() + IST_OFFSET);

  if (istDate.getUTCHours() < 5) {
    istDate.setUTCDate(istDate.getUTCDate() - 1);
  }

  istDate.setUTCHours(5, 0, 0, 0);
  return new Date(istDate.getTime() - IST_OFFSET);
};

/**
 * Get the end of the attendance day (5:00 AM IST on the next day) in UTC for a given reference date.
 */
const getAttendanceDayEnd = (date = new Date()) => {
  const start = getAttendanceDayStart(date);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
};

/**
 * Get the shift end time in UTC for a given check-in date and office endTime ("HH:MM" in IST).
 */
const getShiftEnd = (checkInDate, endTimeString = '20:00') => {
  let [endH, endM] = String(endTimeString || '20:00').split(':').map(Number);
  if (Number.isNaN(endH) || Number.isNaN(endM) || endH < 0 || endH > 23 || endM < 0 || endM > 59) {
    endH = 20;
    endM = 0;
  }

  const istDate = new Date(new Date(checkInDate).getTime() + IST_OFFSET);
  const checkInDay = new Date(istDate);
  checkInDay.setUTCHours(0, 0, 0, 0);

  const endIstDate = new Date(checkInDay);
  endIstDate.setUTCHours(endH, endM, 0, 0);

  const checkInHour = istDate.getUTCHours();
  // Overnight/early-morning shift end (< 5 AM, or morning shift ending before 12 PM after afternoon/evening check-in)
  if ((endH < 5 || (endH < 12 && checkInHour >= 12)) && checkInHour >= 5) {
    endIstDate.setUTCDate(endIstDate.getUTCDate() + 1);
  }

  // Guarantee shift end is never earlier than check-in itself
  const resultUtc = new Date(endIstDate.getTime() - IST_OFFSET);
  if (resultUtc <= checkInDate) {
    return new Date(resultUtc.getTime() + 24 * 60 * 60 * 1000);
  }
  return resultUtc;
};

module.exports = {
  getISTDate,
  formatISTYMD,
  formatISTDisplayDate,
  formatISTTime,
  getAttendanceDayStart,
  getAttendanceDayEnd,
  getShiftEnd,
  IST_OFFSET
};
