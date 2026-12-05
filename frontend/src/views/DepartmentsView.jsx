import React, { useEffect, useState, useCallback } from 'react';
import axios from '../api/axios';
import { RefreshCw, MoreVertical, Edit2, Trash2, Plus, Briefcase } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import Skeleton from '../components/Skeleton';
import { Button, Card, StatusBadge, Modal, ConfirmDialog, EmptyState } from '../components/ui';

const DepartmentsView = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'COMPANY_ADMIN' || user?.role === 'SUPER_ADMIN';
    const [depts, setDepts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editSector, setEditSector] = useState(null);
    const [activeMenu, setActiveMenu] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const { showToast } = useToast();

    const fetchD = useCallback(async () => {
        if (!isAdmin) return;
        setRefreshing(true);
        try {
            const r = await axios.get('admin/sectors');
            setDepts(Array.isArray(r.data) ? r.data : []);
        } catch (err) {
            console.error('Department fetch failure:', err);
            showToast('Unable to load departments.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAdmin, showToast]);

    useEffect(() => {
        fetchD();
    }, [fetchD]);

    const handleDelete = async (id) => {
        try {
            await axios.delete(`admin/sectors/${id}`);
            showToast('Department deleted.', 'success');
            setConfirmDelete(null);
            fetchD();
        } catch (e) {
            showToast(e.response?.data?.error || 'Unable to delete department.', 'error');
        }
    };

    return (
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Departments
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Organize employees into departments and functional teams
                    </p>
                </div>
                <div className="flex items-center gap-2.5">
                    <Button variant="secondary" onClick={fetchD} title="Refresh">
                        <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
                    </Button>
                    <Button onClick={() => setShowModal(true)}>
                        <Plus size={15} /> Add Department
                    </Button>
                </div>
            </div>

            <Card padded={false} className="overflow-visible">
                {loading ? (
                    <div className="p-6 space-y-3">
                        {Array(5)
                            .fill(0)
                            .map((_, i) => (
                                <Skeleton key={i} height={46} />
                            ))}
                    </div>
                ) : depts.length === 0 ? (
                    <EmptyState
                        icon={Briefcase}
                        title="No departments yet"
                        description="Create departments to group employees and simplify reporting."
                        actionLabel="Add Department"
                        onAction={() => setShowModal(true)}
                    />
                ) : (
                    <>
                        <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        <th className="py-3.5 px-5">Department Name</th>
                                        <th className="py-3.5 px-4">ID</th>
                                        <th className="py-3.5 px-4">Team Size</th>
                                        <th className="py-3.5 px-5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                                    {depts.map((d) => (
                                        <tr
                                            key={d.id}
                                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                        >
                                            <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-white">
                                                {d.name}
                                            </td>
                                            <td className="py-3.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                                                {d.id.slice(-8).toUpperCase()}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <StatusBadge tone="brand">{d.employeeCount || 0} Employees</StatusBadge>
                                            </td>
                                            <td className="py-3.5 px-5 text-right relative">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveMenu(activeMenu === d.id ? null : d.id)}
                                                    className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                                                >
                                                    <MoreVertical size={16} />
                                                </button>

                                                {activeMenu === d.id && (
                                                    <>
                                                        <div
                                                            className="fixed inset-0 z-40"
                                                            onClick={() => setActiveMenu(null)}
                                                        />
                                                        <div className="absolute right-5 top-11 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl shadow-xl z-50 py-1.5 text-left">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditSector(d);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                                                            >
                                                                <Edit2 size={14} className="text-indigo-500" /> Edit
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setConfirmDelete(d);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                                                            >
                                                                <Trash2 size={14} /> Delete
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="sm:hidden divide-y divide-slate-100 dark:divide-white/[0.08]">
                            {depts.map((d) => (
                                <div key={d.id} className="p-4 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-bold text-slate-900 dark:text-white">{d.name}</p>
                                        <p className="text-xs text-slate-500 mt-0.5">{d.employeeCount || 0} employees</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button size="sm" variant="secondary" onClick={() => setEditSector(d)}>
                                            Edit
                                        </Button>
                                        <Button size="sm" variant="danger-soft" onClick={() => setConfirmDelete(d)}>
                                            Delete
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </Card>

            {/* Add Modal */}
            <Modal open={showModal} onClose={() => setShowModal(false)} title="Add Department" size="sm">
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                            await axios.post('admin/sectors', { name: e.target.c.value });
                            showToast('Department added.', 'success');
                            setShowModal(false);
                            fetchD();
                        } catch (err) {
                            showToast(err.response?.data?.error || 'Unable to add department.', 'error');
                        }
                    }}
                    className="space-y-4"
                >
                    <div>
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                            Department Name
                        </label>
                        <input name="c" placeholder="e.g. Operations" required autoComplete="off" className="proto-input" />
                    </div>
                    <Button type="submit" className="w-full" size="lg">
                        Save Department
                    </Button>
                </form>
            </Modal>

            {/* Edit Modal */}
            <Modal
                open={Boolean(editSector)}
                onClose={() => setEditSector(null)}
                title="Update Department Name"
                size="sm"
            >
                {editSector && (
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            try {
                                await axios.put(`admin/sectors/${editSector.id}`, { name: e.target.c.value });
                                showToast('Department updated.', 'success');
                                setEditSector(null);
                                fetchD();
                            } catch (err) {
                                showToast(err.response?.data?.error || 'Unable to update department.', 'error');
                            }
                        }}
                        className="space-y-4"
                    >
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Department Name
                            </label>
                            <input
                                name="c"
                                defaultValue={editSector.name}
                                required
                                autoComplete="off"
                                className="proto-input"
                            />
                        </div>
                        <Button type="submit" className="w-full" size="lg">
                            Save Changes
                        </Button>
                    </form>
                )}
            </Modal>

            <ConfirmDialog
                open={Boolean(confirmDelete)}
                onClose={() => setConfirmDelete(null)}
                onConfirm={() => handleDelete(confirmDelete.id)}
                title="Delete Department?"
                message={`Delete ${confirmDelete?.name}? Employees in this department will become unassigned.`}
                confirmLabel="Delete"
            />
        </div>
    );
};

export default DepartmentsView;
