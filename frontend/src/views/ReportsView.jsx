import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import axios from '../api/axios';
import { RefreshCw, FileSpreadsheet, FileText, Plus, Calendar } from 'lucide-react';
import { adminService } from '../api/services/adminService';
import StatsCards from '../components/reports/StatsCards';
import AttendanceTable from '../components/reports/AttendanceTable';
import HolidayRegistryModal from '../components/reports/HolidayRegistryModal';
import EmployeeSelector from '../components/reports/EmployeeSelector';
import ModernSelect from '../components/ModernSelect';
import { exportToExcel, exportToPDF } from '../utils/reportExport';
import { Button, Card, Modal } from '../components/ui';

const ReportsView = ({ selectedUser, setSelectedUser, range, setRange, customDates, setCustomDates, globalSearch }) => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN' || user?.role === 'SUPER_ADMIN';

    const [logs, setLogs] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [offices, setOffices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [mode, setMode] = useState('detailed');
    const [holidays, setHolidays] = useState(() => {
        try {
            const parsed = JSON.parse(localStorage.getItem('company_holidays') || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [notices, setNotices] = useState([]);
    const [showHolidayModal, setShowHolidayModal] = useState(false);
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [editModal, setEditModal] = useState(null);
    const [savingLog, setSavingLog] = useState(false);
    const [exportingType, setExportingType] = useState(null);

    const months = [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
    ];

    const years = useMemo(() => {
        const current = new Date().getFullYear();
        const arr = [];
        for (let i = current; i >= current - 4; i--) arr.push(i);
        return arr;
    }, []);

    const getDist = (lat1, lon1, lat2, lon2) => {
        const R = 6371e3;
        const p1 = (lat1 * Math.PI) / 180;
        const p2 = (lat2 * Math.PI) / 180;
        const dp = ((lat2 - lat1) * Math.PI) / 180;
        const dl = ((lon2 - lon1) * Math.PI) / 180;
        const a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    const resolveLoc = (l, offList) => {
        if (!l.checkInLocation || !offList.length) return l.checkInIp || 'Office';
        const [lat, lng] = l.checkInLocation.split(',').map(Number);
        for (const o of offList) {
            const [oLat, oLng] = o.location.split(',').map(Number);
            if (getDist(lat, lng, oLat, oLng) <= (o.radius || 100)) return o.name;
        }
        return 'Field / Outside';
    };

    const fetchL = useCallback(async () => {
        if (!isAdmin) return;
        setRefreshing(true);
        try {
            const params = { range };
            if (range === 'custom' && customDates.start && customDates.end) {
                params.start = customDates.start;
                params.end = customDates.end;
            } else if (range === 'monthly') {
                const pad = (n) => String(n).padStart(2, '0');
                const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();
                params.range = 'custom';
                params.start = `${selectedYear}-${pad(selectedMonth + 1)}-01`;
                params.end = `${selectedYear}-${pad(selectedMonth + 1)}-${pad(lastDay)}`;
            }
            if (selectedUser) params.userId = selectedUser;

            const data = await adminService.getLogs(params);
            setLogs(Array.isArray(data) ? data : []);

            const noticesData = await adminService.getNotices();
            setNotices((noticesData || []).filter((n) => n.type === 'HOLIDAY' && n.scheduledDate));
        } catch (err) {
            console.error('Reporting Fetch Failure:', err);
            showToast('Unable to load attendance logs.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [range, customDates, selectedUser, isAdmin, showToast, selectedMonth, selectedYear]);

    useEffect(() => {
        if (!isAdmin) return;
        const fetchMetadata = async () => {
            try {
                const [empData, officeData] = await Promise.all([
                    adminService.getEmployees(),
                    adminService.getOffices(),
                ]);
                setEmployees(Array.isArray(empData) ? empData : []);
                setOffices(Array.isArray(officeData) ? officeData : []);
            } catch (err) {
                console.error('Reporting Metadata Failure:', err);
                showToast(err.response?.data?.error || 'Unable to load employees or offices.', 'warning');
            }
        };
        fetchMetadata();
    }, [isAdmin, showToast]);

    useEffect(() => {
        if (isAdmin) fetchL();
    }, [fetchL, isAdmin]);

    useEffect(() => {
        if (mode === 'absent') {
            setSelectedUser('');
            setRange('today');
        }
    }, [mode, setSelectedUser, setRange]);

    const stats = useMemo(() => {
        if (!logs.length) return null;

        const uniqueDaysSet = new Set();
        const userDayPresence = new Set();

        logs.forEach((l) => {
            const dateStr = new Date(l.date || l.checkIn).toDateString();
            uniqueDaysSet.add(dateStr);
            if (l.status === 'PRESENT' || l.status === 'LATE') {
                userDayPresence.add(`${l.userId}-${dateStr}`);
            }
        });

        const totalPotentialUserDays = selectedUser ? uniqueDaysSet.size : employees.length * uniqueDaysSet.size;
        const actualPresentUserDays = userDayPresence.size;
        const punctuality =
            totalPotentialUserDays > 0 ? Math.round((actualPresentUserDays / totalPotentialUserDays) * 100) : 0;

        const totalHours = logs.reduce((acc, l) => {
            if (l.checkIn && l.checkOut) {
                return acc + (new Date(l.checkOut) - new Date(l.checkIn)) / 3600000;
            }
            return acc;
        }, 0);

        const checkInTimes = logs
            .filter((l) => l.checkIn)
            .map((l) => new Date(l.checkIn).getHours() * 60 + new Date(l.checkIn).getMinutes());
        const avgCheckIn = checkInTimes.length
            ? Math.round(checkInTimes.reduce((a, b) => a + b, 0) / checkInTimes.length)
            : 0;
        const avgCheckInStr = `${Math.floor(avgCheckIn / 60)}:${(avgCheckIn % 60).toString().padStart(2, '0')}`;

        return {
            punctuality,
            totalDays: uniqueDaysSet.size,
            totalHours: totalHours.toFixed(1),
            avgCheckIn: avgCheckInStr,
        };
    }, [logs, selectedUser, employees]);

    const filtered = useMemo(() => {
        let base = logs;

        if (mode === 'absent') {
            const today = new Date().toDateString();
            const missing = employees.filter((emp) => {
                const hasLog = logs.some(
                    (l) => l.userId === emp.id && new Date(l.date || l.checkIn).toDateString() === today
                );
                return !hasLog && emp.role !== 'ADMIN' && emp.isActive !== false;
            });

            return missing.map((emp) => ({
                date: new Date(),
                checkIn: null,
                status: 'ABSENT',
                user: emp,
                isVirtual: true,
                notes: 'Not Checked In Today',
            }));
        }

        if (selectedUser) {
            base = logs.filter((l) => String(l.userId) === String(selectedUser));
        }

        if (globalSearch) {
            base = base.filter(
                (l) =>
                    l.user?.name?.toLowerCase().includes(globalSearch.toLowerCase()) ||
                    l.user?.email?.toLowerCase().includes(globalSearch.toLowerCase())
            );
        }
        return base;
    }, [logs, mode, globalSearch, selectedUser, employees]);

    const openEditModal = (log) => {
        const ymd = log.checkIn
            ? new Date(log.checkIn).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
            : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const toHHMM = (d) =>
            d
                ? new Date(d).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Kolkata',
                  })
                : '';
        setEditModal({
            mode: 'edit',
            id: log.id,
            userId: log.userId,
            employeeName: log.user?.name || 'Employee',
            date: ymd,
            checkInTime: toHHMM(log.checkIn) || '09:30',
            checkOutTime: log.checkOut && !log.isAutoCheckout ? toHHMM(log.checkOut) : '',
            status: log.status || 'PRESENT',
            notes: log.notes || '',
        });
    };

    const handleSaveAdjustment = async (e) => {
        e.preventDefault();
        if (!editModal) return;
        setSavingLog(true);
        try {
            const checkIn = new Date(`${editModal.date}T${editModal.checkInTime}:00+05:30`).toISOString();
            const checkOut = editModal.checkOutTime
                ? new Date(`${editModal.date}T${editModal.checkOutTime}:00+05:30`).toISOString()
                : null;
            if (editModal.mode === 'edit' && editModal.id) {
                await axios.put(`admin/logs/${editModal.id}`, {
                    checkIn,
                    checkOut,
                    status: editModal.status,
                    notes: editModal.notes,
                });
                showToast('Attendance log updated.', 'success');
            } else {
                await axios.post('admin/logs/manual', {
                    userId: editModal.userId,
                    checkIn,
                    checkOut,
                    status: editModal.status,
                    notes: editModal.notes,
                });
                showToast('Manual attendance recorded.', 'success');
            }
            setEditModal(null);
            fetchL();
        } catch (err) {
            showToast(err.response?.data?.error || 'Failed to save adjustment.', 'error');
        } finally {
            setSavingLog(false);
        }
    };

    const handleExcelExport = async () => {
        setExportingType('excel');
        try {
            await exportToExcel({
                selectedUser,
                employees,
                logs,
                range,
                customDates,
                selectedMonth,
                selectedYear,
                holidays,
                notices,
                resolveLoc,
                offices,
                showToast,
            });
        } finally {
            setExportingType(null);
        }
    };

    const handlePDFExport = async () => {
        setExportingType('pdf');
        try {
            await exportToPDF({
                selectedUser,
                employees,
                logs,
                range,
                customDates,
                selectedMonth,
                selectedYear,
                holidays,
                notices,
                showToast,
            });
        } finally {
            setExportingType(null);
        }
    };

    return (
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Attendance Logs & Reports
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Filter check-ins by employee or date window, adjust entries, and export payroll reports
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setShowHolidayModal(true)}>
                        <Calendar size={14} /> Holidays
                    </Button>
                    <Button variant="secondary" size="sm" loading={exportingType === 'excel'} onClick={handleExcelExport}>
                        <FileSpreadsheet size={14} className="text-emerald-600 dark:text-emerald-400" /> Excel
                    </Button>
                    <Button variant="secondary" size="sm" loading={exportingType === 'pdf'} onClick={handlePDFExport}>
                        <FileText size={14} className="text-rose-600 dark:text-rose-400" /> PDF
                    </Button>
                    <Button
                        size="sm"
                        onClick={() =>
                            setEditModal({
                                mode: 'create',
                                userId: selectedUser || employees[0]?.id || '',
                                date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
                                checkInTime: '09:30',
                                checkOutTime: '18:30',
                                status: 'PRESENT',
                                notes: 'Admin manual entry',
                            })
                        }
                    >
                        <Plus size={14} /> Add Punch
                    </Button>
                </div>
            </div>

            <StatsCards loading={loading} stats={stats} />

            <Card padded={false} className="overflow-visible">
                {/* Filter Toolbar */}
                <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                                <button
                                    type="button"
                                    onClick={() => setMode('detailed')}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                        mode === 'detailed'
                                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-400'
                                    }`}
                                >
                                    Detailed Logs
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('absent')}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                        mode === 'absent'
                                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-400'
                                    }`}
                                >
                                    Absent Today
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {mode !== 'absent' && (
                                <EmployeeSelector
                                    employees={employees}
                                    selectedUser={selectedUser}
                                    setSelectedUser={setSelectedUser}
                                />
                            )}
                            <Button variant="secondary" size="sm" onClick={fetchL} title="Refresh">
                                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                            </Button>
                        </div>
                    </div>

                    {mode !== 'absent' && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                                {['all', 'today', 'weekly', 'monthly', 'yearly', 'custom'].map((r) => (
                                    <button
                                        key={r}
                                        type="button"
                                        onClick={() => setRange(r)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                                            range === r
                                                ? 'bg-indigo-600 text-white shadow-sm'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                    >
                                        {r === 'all' ? 'All Time' : r}
                                    </button>
                                ))}
                            </div>

                            {range === 'custom' && (
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="font-semibold text-slate-500">From</span>
                                    <input
                                        type="date"
                                        value={customDates.start}
                                        onChange={(e) =>
                                            setCustomDates((prev) => ({ ...prev, start: e.target.value }))
                                        }
                                        className="proto-input py-1.5 w-auto"
                                    />
                                    <span className="font-semibold text-slate-500">To</span>
                                    <input
                                        type="date"
                                        value={customDates.end}
                                        onChange={(e) =>
                                            setCustomDates((prev) => ({ ...prev, end: e.target.value }))
                                        }
                                        className="proto-input py-1.5 w-auto"
                                    />
                                </div>
                            )}

                            {range === 'monthly' && (
                                <div className="flex items-center gap-2">
                                    <ModernSelect
                                        value={selectedMonth}
                                        onChange={setSelectedMonth}
                                        options={months.map((m, i) => ({ label: m, value: i }))}
                                    />
                                    <ModernSelect
                                        value={selectedYear}
                                        onChange={setSelectedYear}
                                        options={years.map((y) => ({ label: String(y), value: y }))}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <AttendanceTable
                    loading={loading}
                    filtered={filtered}
                    selectedUser={selectedUser}
                    resolveLoc={resolveLoc}
                    offices={offices}
                    onEditLog={openEditModal}
                />
            </Card>

            <HolidayRegistryModal
                isOpen={showHolidayModal}
                onClose={() => setShowHolidayModal(false)}
                holidays={holidays}
                setHolidays={setHolidays}
            />

            <Modal
                open={Boolean(editModal)}
                onClose={() => setEditModal(null)}
                title={editModal?.mode === 'edit' ? `Adjust Log: ${editModal?.employeeName}` : 'Record Manual Punch'}
                size="sm"
            >
                {editModal && (
                    <form onSubmit={handleSaveAdjustment} className="space-y-4">
                        {editModal.mode === 'create' && (
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Employee
                                </label>
                                <select
                                    value={editModal.userId}
                                    onChange={(e) => setEditModal({ ...editModal, userId: e.target.value })}
                                    required
                                    className="proto-input"
                                >
                                    {employees.map((emp) => (
                                        <option key={emp.id} value={emp.id}>
                                            {emp.name} ({emp.email})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Shift Date (IST)
                            </label>
                            <input
                                type="date"
                                value={editModal.date}
                                onChange={(e) => setEditModal({ ...editModal, date: e.target.value })}
                                required
                                className="proto-input"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Check-In
                                </label>
                                <input
                                    type="time"
                                    value={editModal.checkInTime}
                                    onChange={(e) => setEditModal({ ...editModal, checkInTime: e.target.value })}
                                    required
                                    className="proto-input"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                    Check-Out
                                </label>
                                <input
                                    type="time"
                                    value={editModal.checkOutTime}
                                    onChange={(e) => setEditModal({ ...editModal, checkOutTime: e.target.value })}
                                    className="proto-input"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Status
                            </label>
                            <select
                                value={editModal.status}
                                onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}
                                className="proto-input"
                            >
                                <option value="PRESENT">PRESENT</option>
                                <option value="LATE">LATE</option>
                                <option value="ABSENT">ABSENT</option>
                                <option value="LEAVE">LEAVE</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Notes
                            </label>
                            <input
                                type="text"
                                value={editModal.notes}
                                onChange={(e) => setEditModal({ ...editModal, notes: e.target.value })}
                                className="proto-input"
                                placeholder="Admin manual adjustment"
                            />
                        </div>
                        <Button type="submit" loading={savingLog} className="w-full" size="lg">
                            Save Attendance
                        </Button>
                    </form>
                )}
            </Modal>
        </div>
    );
};

export default ReportsView;
