const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  validate,
  missedCheckoutReasonSchema,
  addEmployeeSchema,
  bulkImportEmployeesSchema,
  adjustAttendanceLogSchema,
  createOfficeSchema,
  processDecisionSchema,
} = require('../utils/validators');

function runMiddleware(schema, body) {
  let statusCode = 200;
  let jsonBody = null;
  let nextCalled = false;
  const req = { body };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      jsonBody = payload;
      return this;
    },
  };
  validate(schema)(req, res, () => {
    nextCalled = true;
  });
  return { statusCode, jsonBody, nextCalled, parsedBody: req.body };
}

describe('Request Validation Schemas', () => {
  it('accepts valid office creation and rejects invalid coordinates', () => {
    const valid = runMiddleware(createOfficeSchema, {
      name: 'Mumbai HQ',
      address: 'BKC Block G',
      location: '19.0607, 72.8634',
      radius: 150,
      startTime: '09:00',
      endTime: '18:30',
    });
    assert.strictEqual(valid.nextCalled, true);
    assert.strictEqual(valid.parsedBody.radius, 150);

    const invalid = runMiddleware(createOfficeSchema, {
      name: 'Bad HQ',
      address: 'Somewhere',
      location: 'not-coords',
      radius: 2,
    });
    assert.strictEqual(invalid.nextCalled, false);
    assert.strictEqual(invalid.statusCode, 400);
    assert.strictEqual(invalid.jsonBody.error, 'Validation Failed');
  });

  it('validates addEmployee, bulkImport, adjustAttendanceLog, missedCheckout, and processDecision', () => {
    assert.strictEqual(
      runMiddleware(addEmployeeSchema, {
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: 'password123',
        sectorId: null,
      }).nextCalled,
      true
    );

    assert.strictEqual(
      runMiddleware(bulkImportEmployeesSchema, { employees: [] }).statusCode,
      400
    );

    assert.strictEqual(
      runMiddleware(adjustAttendanceLogSchema, {
        userId: 'user-1',
        checkIn: '2026-12-05T04:00:00.000Z',
        checkOut: null,
        status: 'PRESENT',
      }).nextCalled,
      true
    );

    assert.strictEqual(
      runMiddleware(missedCheckoutReasonSchema, {
        attendanceId: 'att-1',
        reason: 'Phone battery died during transit',
      }).nextCalled,
      true
    );

    assert.strictEqual(
      runMiddleware(processDecisionSchema, { action: 'APPROVE' }).nextCalled,
      true
    );
    assert.strictEqual(
      runMiddleware(processDecisionSchema, { action: 'DELETE_ALL' }).statusCode,
      400
    );
  });
});
