import React from 'react';
import { Calendar, Trash2 } from 'lucide-react';
import { Modal, Button } from '../ui';

const HolidayRegistryModal = ({ isOpen, onClose, holidays = [], setHolidays }) => {
    const handleRemove = (h) => {
        const next = holidays.filter((x) => x !== h);
        setHolidays(next);
        localStorage.setItem('company_holidays', JSON.stringify(next));
    };

    const handleAdd = (e) => {
        e.preventDefault();
        const date = e.target.date.value;
        if (date && !holidays.includes(date)) {
            const next = [...holidays, date];
            setHolidays(next);
            localStorage.setItem('company_holidays', JSON.stringify(next));
            e.target.reset();
        }
    };

    return (
        <Modal
            open={isOpen}
            onClose={onClose}
            title="Company Holiday Registry"
            subtitle="Dates added here are excluded from absence reporting"
            size="sm"
        >
            <div className="space-y-4">
                <div className="space-y-2 max-h-[220px] overflow-y-auto custom-scrollbar">
                    {holidays.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-6">No custom holidays registered yet.</p>
                    ) : (
                        holidays.map((h) => (
                            <div
                                key={h}
                                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10"
                            >
                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                    <Calendar size={14} className="text-emerald-600 dark:text-emerald-400" />
                                    {new Date(h).toLocaleDateString('en-GB')}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => handleRemove(h)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                                    title="Remove holiday"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))
                    )}
                </div>

                <form onSubmit={handleAdd} className="flex gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                    <input type="date" name="date" required className="proto-input flex-1" />
                    <Button type="submit" variant="success">
                        Add
                    </Button>
                </form>
            </div>
        </Modal>
    );
};

export default HolidayRegistryModal;
