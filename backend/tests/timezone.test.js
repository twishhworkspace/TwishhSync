const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const tz = require('../utils/timezone');

describe('IST Timezone Utilities', () => {
  it('formats YYYY-MM-DD in IST across UTC midnight rollover', () => {
    assert.equal(tz.formatISTYMD('2026-12-03T18:40:00.000Z'), '2026-12-04');
    assert.equal(tz.formatISTDisplayDate('2026-12-03T18:40:00.000Z'), '04/12/2026');
  });

  it('aligns attendance day to 05:00 AM IST boundary', () => {
    const start = tz.getAttendanceDayStart(new Date('2026-12-03T18:40:00.000Z'));
    assert.equal(start.toISOString(), '2026-12-02T23:30:00.000Z');
    const end = tz.getAttendanceDayEnd(new Date('2026-12-03T18:40:00.000Z'));
    assert.equal(end.getTime() - start.getTime(), 24 * 60 * 60 * 1000);
  });

  it('computes overnight shift end correctly for early morning endTime', () => {
    const shiftEnd = tz.getShiftEnd(new Date('2026-12-03T16:30:00.000Z'), '04:00');
    assert.equal(shiftEnd.toISOString(), '2026-12-03T22:30:00.000Z');
  });
});

