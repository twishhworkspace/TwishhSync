import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, User, X, Check } from 'lucide-react';

const EmployeeSelector = ({ employees = [], selectedUser, setSelectedUser }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const dropdownRef = useRef(null);

    const selectedEmployee = useMemo(
        () => employees.find((e) => String(e.id) === String(selectedUser)),
        [employees, selectedUser]
    );

    const filteredEmployees = useMemo(() => {
        if (!searchTerm) return employees;
        return employees.filter(
            (e) =>
                e.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                e.email?.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [employees, searchTerm]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border transition-all duration-150 min-w-[200px] text-left cursor-pointer ${
                    isOpen
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
            >
                <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                    <User size={14} />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {selectedEmployee ? selectedEmployee.name : 'All Employees'}
                    </p>
                    {selectedEmployee && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {selectedEmployee.email}
                        </p>
                    )}
                </div>
                <ChevronDown
                    size={14}
                    className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-indigo-600 dark:text-indigo-400' : ''
                    }`}
                />
            </button>

            {isOpen && (
                <div className="absolute top-full mt-1.5 left-0 sm:left-auto sm:right-0 w-72 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl z-[120] overflow-hidden">
                    <div className="p-2.5 border-b border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40">
                        <div className="relative">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search employees..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                autoFocus
                                className="proto-input py-2 pl-9 pr-8 text-xs"
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="max-h-[280px] overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedUser('');
                                setIsOpen(false);
                            }}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                !selectedUser
                                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                                    : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                            }`}
                        >
                            <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    !selectedUser
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                }`}
                            >
                                <User size={15} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold">All Employees</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Company-wide logs
                                </p>
                            </div>
                            {!selectedUser && <Check size={14} />}
                        </button>

                        <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                            Employees
                        </div>

                        {filteredEmployees.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-slate-500">
                                No matching employees
                            </div>
                        ) : (
                            filteredEmployees.map((e) => {
                                const active = String(selectedUser) === String(e.id);
                                return (
                                    <button
                                        type="button"
                                        key={e.id}
                                        onClick={() => {
                                            setSelectedUser(e.id);
                                            setIsOpen(false);
                                        }}
                                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                                                : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                                        }`}
                                    >
                                        <div
                                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                                                active
                                                    ? 'bg-indigo-600 text-white'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                            }`}
                                        >
                                            {e.name?.charAt(0)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-semibold truncate">{e.name}</p>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                                {e.email}
                                            </p>
                                        </div>
                                        {active && <Check size={14} />}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmployeeSelector;
