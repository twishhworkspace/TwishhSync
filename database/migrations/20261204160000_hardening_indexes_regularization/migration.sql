-- Idempotent additive migration safe for both pre-existing Neon DBs and clean deployments.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "weeklyOff" TEXT DEFAULT 'Sunday';
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "LeaveRequest" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CompanyNotice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'NOTICE',
    "scheduledDate" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CompanyNotice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RegularizationRequest" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attendanceDate" TIMESTAMP(3) NOT NULL,
    "requestedIn" TIMESTAMP(3) NOT NULL,
    "requestedOut" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegularizationRequest_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveRequest_companyId_fkey') THEN
        ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveRequest_userId_fkey') THEN
        ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CompanyNotice_companyId_fkey') THEN
        ALTER TABLE "CompanyNotice" ADD CONSTRAINT "CompanyNotice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RegularizationRequest_companyId_fkey') THEN
        ALTER TABLE "RegularizationRequest" ADD CONSTRAINT "RegularizationRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RegularizationRequest_userId_fkey') THEN
        ALTER TABLE "RegularizationRequest" ADD CONSTRAINT "RegularizationRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "User_companyId_idx" ON "User"("companyId");
CREATE INDEX IF NOT EXISTS "User_sectorId_idx" ON "User"("sectorId");
CREATE INDEX IF NOT EXISTS "User_companyId_isActive_idx" ON "User"("companyId", "isActive");

CREATE INDEX IF NOT EXISTS "LeaveRequest_companyId_status_idx" ON "LeaveRequest"("companyId", "status");
CREATE INDEX IF NOT EXISTS "LeaveRequest_userId_startDate_idx" ON "LeaveRequest"("userId", "startDate");

CREATE INDEX IF NOT EXISTS "Attendance_companyId_checkIn_idx" ON "Attendance"("companyId", "checkIn");
CREATE INDEX IF NOT EXISTS "Attendance_userId_checkIn_idx" ON "Attendance"("userId", "checkIn");
CREATE INDEX IF NOT EXISTS "Attendance_companyId_status_idx" ON "Attendance"("companyId", "status");

CREATE INDEX IF NOT EXISTS "OutLocationRequest_companyId_status_idx" ON "OutLocationRequest"("companyId", "status");
CREATE INDEX IF NOT EXISTS "OutLocationRequest_userId_createdAt_idx" ON "OutLocationRequest"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "Office_companyId_idx" ON "Office"("companyId");
CREATE INDEX IF NOT EXISTS "SupportTicket_companyId_idx" ON "SupportTicket"("companyId");
CREATE INDEX IF NOT EXISTS "TicketReply_ticketId_idx" ON "TicketReply"("ticketId");
CREATE INDEX IF NOT EXISTS "CompanyNotice_companyId_active_idx" ON "CompanyNotice"("companyId", "active");
CREATE INDEX IF NOT EXISTS "ArchivedAttendance_companyId_checkIn_idx" ON "ArchivedAttendance"("companyId", "checkIn");

CREATE INDEX IF NOT EXISTS "RegularizationRequest_companyId_status_idx" ON "RegularizationRequest"("companyId", "status");
CREATE INDEX IF NOT EXISTS "RegularizationRequest_userId_createdAt_idx" ON "RegularizationRequest"("userId", "createdAt");

