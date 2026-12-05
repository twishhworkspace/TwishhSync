import React from 'react';
import {
    LayoutDashboard,
    Users,
    Briefcase,
    Map,
    FileText,
    ShieldCheck,
    Settings,
    LogOut,
    MessageSquare,
    Globe,
    Building,
    Radio,
    Clock,
    X,
    PanelLeftClose,
    PanelLeftOpen,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const GlobalSidebar = ({
    user,
    view,
    setView,
    onLogout,
    isOpen,
    setIsOpen,
    collapsed = false,
    onToggleCollapse,
    pendingApprovalsCount = 0,
}) => {
    if (!user) return null;

    const isAdmin = user.role === 'ADMIN' || user.role === 'COMPANY_ADMIN';
    const isSuper = user.role === 'SUPER_ADMIN';

    const sections = isSuper
        ? [
              {
                  title: 'Platform',
                  items: [
                      { id: 'master-dashboard', label: 'Overview', icon: Globe },
                      { id: 'master-companies', label: 'Companies', icon: Building },
                      { id: 'support-hub', label: 'Support Center', icon: MessageSquare },
                      { id: 'broadcasts', label: 'System Alerts', icon: Radio },
                  ],
              },
              {
                  title: 'Account',
                  items: [{ id: 'master-profile', label: 'My Profile', icon: ShieldCheck }],
              },
          ]
        : isAdmin
        ? [
              {
                  title: 'Overview',
                  items: [
                      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
                      { id: 'reports', label: 'Attendance Logs', icon: FileText },
                      {
                          id: 'requests',
                          label: 'Approvals',
                          icon: ShieldCheck,
                          badge: pendingApprovalsCount,
                      },
                  ],
              },
              {
                  title: 'Organization',
                  items: [
                      { id: 'personnel', label: 'Employees', icon: Users },
                      { id: 'departments', label: 'Departments', icon: Briefcase },
                      { id: 'spatial-intel', label: 'Office Locations', icon: Map },
                  ],
              },
              {
                  title: 'Workspace',
                  items: [
                      { id: 'notices', label: 'Notices & Holidays', icon: Radio },
                      { id: 'support', label: 'Support', icon: MessageSquare },
                      { id: 'settings', label: 'Settings', icon: Settings },
                  ],
              },
          ]
        : [
              {
                  title: 'Attendance',
                  items: [
                      { id: 'terminal', label: 'Check In / Out', icon: ShieldCheck },
                      { id: 'my-history', label: 'My Attendance', icon: Clock },
                      { id: 'requests', label: 'Leave & Regularize', icon: FileText },
                  ],
              },
              {
                  title: 'Account',
                  items: [{ id: 'settings', label: 'My Profile', icon: Settings }],
              },
          ];

    return (
        <>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setIsOpen(false)}
                        className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/70 backdrop-blur-sm z-[180] lg:hidden"
                    />
                )}
            </AnimatePresence>

            <aside
                className={`fixed lg:relative top-0 left-0 ${
                    collapsed ? 'lg:w-[76px] w-[264px]' : 'w-[264px]'
                } bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-white/[0.08] flex flex-col h-screen z-[190] shrink-0 transition-all duration-200 ease-out lg:translate-x-0 ${
                    isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
                }`}
            >
                {/* Brand Header */}
                <div
                    className={`h-16 border-b border-slate-100 dark:border-white/[0.06] flex items-center shrink-0 ${
                        collapsed ? 'lg:justify-center lg:px-2 px-5 justify-between' : 'px-4 justify-between'
                    }`}
                >
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center overflow-hidden p-1.5 shrink-0">
                            <img src="/logo.png" alt="TwishhSync" className="w-full h-full object-contain" />
                        </div>
                        <div className={`leading-none min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
                            <span className="text-base font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
                                Twishh<span className="text-indigo-600 dark:text-indigo-400">Sync</span>
                            </span>
                            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mt-0.5 truncate max-w-[130px]">
                                {user.company?.name || 'Workspace Hub'}
                            </p>
                        </div>
                    </div>

                    {onToggleCollapse && (
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                            className={`hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer ${
                                collapsed ? 'lg:hidden' : ''
                            }`}
                        >
                            <PanelLeftClose size={17} />
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        aria-label="Close navigation menu"
                        className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Expand trigger bar when collapsed */}
                {collapsed && onToggleCollapse && (
                    <div className="hidden lg:flex justify-center pt-2">
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            title="Expand sidebar"
                            aria-label="Expand sidebar"
                            className="p-2 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:text-indigo-400 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        >
                            <PanelLeftOpen size={17} />
                        </button>
                    </div>
                )}

                {/* Grouped Navigation */}
                <nav className="flex-1 px-2.5 py-4 space-y-5 overflow-y-auto custom-scrollbar">
                    {sections.map((section) => (
                        <div key={section.title}>
                            <p
                                className={`px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 ${
                                    collapsed ? 'lg:hidden' : ''
                                }`}
                            >
                                {section.title}
                            </p>
                            <div className="space-y-1">
                                {section.items.map((item) => {
                                    const Icon = item.icon;
                                    const isActive = view === item.id;
                                    const hasBadge = typeof item.badge === 'number' && item.badge > 0;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            title={collapsed ? item.label : undefined}
                                            onClick={() => setView(item.id)}
                                            className={`w-full flex items-center ${
                                                collapsed ? 'lg:justify-center lg:px-2 px-3 gap-3' : 'px-3 gap-3'
                                            } py-2.5 rounded-xl text-sm font-medium transition-colors relative cursor-pointer ${
                                                isActive
                                                    ? 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-500/15 dark:text-indigo-300'
                                                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100'
                                            }`}
                                        >
                                            {isActive && (
                                                <motion.span
                                                    layoutId="sidebar-active-pill"
                                                    className="absolute left-0 top-2 bottom-2 w-1 bg-indigo-600 dark:bg-indigo-400 rounded-r-full"
                                                />
                                            )}
                                            <Icon
                                                size={18}
                                                className={
                                                    isActive
                                                        ? 'text-indigo-600 dark:text-indigo-400 shrink-0'
                                                        : 'text-slate-400 dark:text-slate-500 shrink-0'
                                                }
                                            />
                                            <span
                                                className={`truncate flex-1 text-left ${
                                                    collapsed ? 'lg:hidden' : ''
                                                }`}
                                            >
                                                {item.label}
                                            </span>
                                            {hasBadge && (
                                                <span
                                                    className={`${
                                                        collapsed
                                                            ? 'lg:absolute lg:top-1 lg:right-1.5 lg:w-2 lg:h-2 lg:p-0 lg:text-[0px]'
                                                            : ''
                                                    } px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300`}
                                                >
                                                    {item.badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* User Footer */}
                <div className="p-2.5 border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-slate-900/40 shrink-0 space-y-2">
                    <div
                        className={`flex items-center ${
                            collapsed ? 'lg:justify-center lg:p-1.5 p-2 gap-3' : 'px-2.5 py-2 gap-3'
                        } rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/[0.08]`}
                    >
                        <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                            {user.name?.charAt(0)?.toUpperCase() || user.role?.charAt(0)}
                        </div>
                        <div className={`flex-1 min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {user.name}
                            </p>
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate capitalize">
                                {user.role?.toLowerCase().replace(/_/g, ' ')}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onLogout}
                        title={collapsed ? 'Sign out' : undefined}
                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200/80 hover:bg-rose-600 hover:text-white hover:border-rose-600 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20 dark:hover:bg-rose-500 dark:hover:text-white transition-colors font-semibold text-xs cursor-pointer"
                    >
                        <LogOut size={15} />
                        <span className={collapsed ? 'lg:hidden' : ''}>Sign out</span>
                    </button>
                </div>
            </aside>
        </>
    );
};

export default GlobalSidebar;
