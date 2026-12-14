import React, { useState, useEffect } from 'react';
import {
    Home,
    Boxes,
    FileText,
    Truck,
    HeartHandshake,
    History,
    ArrowLeftRight,
    FileSpreadsheet,
    ClipboardList,
    Stethoscope,
    Settings,
    MoreHorizontal,
    X,
    ChevronRight,
    Menu,
    Sun,
    Moon,
    Bell,
    LogOut,
    AlertTriangle,
    PackageCheck,
    ShieldCheck,
    RefreshCw,
    User,
    Shield
} from 'lucide-react';
import { PharmacyDashboardStats } from '../../types';
import { UserAvatar, AccountProfileModal } from '../../../account';

export type PharmacyTab =
    | 'dashboard'
    | 'inventory'
    | 'requests'
    | 'receive'
    | 'dispense'
    | 'history'
    | 'movements'
    | 'reports'
    | 'prescriptions'
    | 'clinical'
    | 'settings';

interface PharmacyLayoutProps {
    activeTab: PharmacyTab;
    onTabChange: (tab: PharmacyTab) => void;
    pendingReceiptsCount?: number;
    pendingRequestsCount?: number;
    pendingRxCount?: number;
    dashboardStats?: PharmacyDashboardStats | null;
    onRefreshStats?: () => void;
    onLogout?: () => void;
    children: React.ReactNode;
}

interface NavItemConfig {
    id: PharmacyTab;
    label: string;
    shortLabel: string;
    description: string;
    icon: React.ElementType;
    badge?: number;
    badgeTone?: 'amber' | 'indigo' | 'emerald' | 'rose';
    group: 'primary' | 'secondary';
}

export const PharmacyLayout: React.FC<PharmacyLayoutProps> = ({
    activeTab,
    onTabChange,
    pendingReceiptsCount = 0,
    pendingRequestsCount = 0,
    pendingRxCount = 0,
    dashboardStats,
    onRefreshStats,
    onLogout,
    children
}) => {
    const [moreSheetOpen, setMoreSheetOpen] = useState(false);
    const [tabletSidebarOpen, setTabletSidebarOpen] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);

    const [isDark, setIsDark] = useState<boolean>(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('pharma_theme') || localStorage.getItem('emedics-theme');
            if (saved === 'dark') return true;
            if (saved === 'light') return false;
            return window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        return false;
    });

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mode = isDark ? 'dark' : 'light';
        localStorage.setItem('pharma_theme', mode);
        localStorage.setItem('emedics-theme', mode);
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(mode);
    }, [isDark]);

    const toggleTheme = () => setIsDark(prev => !prev);

    const [userName, setUserName] = useState<string>(() => (
        typeof window !== 'undefined'
            ? (localStorage.getItem('pharma_fullName') || localStorage.getItem('pharma_userName') || 'City Pharmacist')
            : 'City Pharmacist'
    ));
    const [userEmail, setUserEmail] = useState<string>(() => (
        typeof window !== 'undefined'
            ? (localStorage.getItem('pharma_userEmail') || 'pharmacy@emedics.gov.ph')
            : 'pharmacy@emedics.gov.ph'
    ));
    const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(() => (
        typeof window !== 'undefined'
            ? localStorage.getItem('pharma_profilePhotoUrl')
            : null
    ));
    const [accountModalOpen, setAccountModalOpen] = useState(false);
    const [accountModalTab, setAccountModalTab] = useState<'profile' | 'security'>('profile');

    useEffect(() => {
        const handleProfileUpdated = (e: any) => {
            const p = e.detail;
            if (p) {
                if (p.fullName) setUserName(p.fullName);
                if (p.email) setUserEmail(p.email);
                setProfilePhotoUrl(p.profilePhotoUrl || null);
            }
        };
        window.addEventListener('emedics-profile-updated', handleProfileUpdated);
        return () => window.removeEventListener('emedics-profile-updated', handleProfileUpdated);
    }, []);

    const navItems: NavItemConfig[] = [
        { id: 'dashboard', label: 'Home', shortLabel: 'Home', description: 'Pharmacy operational overview, alerts & quick actions', icon: Home, group: 'primary' },
        { id: 'inventory', label: 'Medicine Inventory', shortLabel: 'Inventory', description: 'Batch-level stock, FEFO order & expiry status', icon: Boxes, group: 'primary' },
        { id: 'requests', label: 'Stock Requests', shortLabel: 'Requests', description: 'Requisition stock from CHO Central Warehouse', icon: FileText, badge: pendingRequestsCount, badgeTone: 'indigo', group: 'primary' },
        { id: 'receive', label: 'Receive Stock', shortLabel: 'Receive', description: 'Verify & receive incoming Warehouse distributions', icon: Truck, badge: pendingReceiptsCount, badgeTone: 'amber', group: 'primary' },
        { id: 'dispense', label: 'Medicine Dispensing', shortLabel: 'Dispensing', description: 'FEFO-allocated patient medicine dispensing', icon: HeartHandshake, group: 'primary' },
        { id: 'history', label: 'Dispensing History', shortLabel: 'History', description: 'Dispensing audit trail & controlled reversals', icon: History, group: 'primary' },
        { id: 'movements', label: 'Inventory Movements', shortLabel: 'Movements', description: 'Immutable batch ledger of receipts, dispenses & reversals', icon: ArrowLeftRight, group: 'secondary' },
        { id: 'reports', label: 'Audit & Reports', shortLabel: 'Reports', description: 'Official CHO Pharmacy reports, exports & printables', icon: FileSpreadsheet, group: 'secondary' },
        { id: 'prescriptions', label: 'Prescriptions', shortLabel: 'Rx Queue', description: 'Incoming clinical e-prescriptions queue', icon: ClipboardList, badge: pendingRxCount, badgeTone: 'indigo', group: 'secondary' },
        { id: 'clinical', label: 'Clinical & Patients', shortLabel: 'Patients', description: 'Patient registry & clinical consultation records', icon: Stethoscope, group: 'secondary' },
        { id: 'settings', label: 'Pharmacy Settings', shortLabel: 'Settings', description: 'Pharmacy facility preferences & account security', icon: Settings, group: 'secondary' }
    ];

    const primaryItems = navItems.filter(i => i.group === 'primary');
    const secondaryItems = navItems.filter(i => i.group === 'secondary');
    const currentItem = navItems.find(i => i.id === activeTab) || navItems[0];

    const mobileBottomTabs: { id: PharmacyTab | 'more'; label: string; icon: React.ElementType; badge?: number }[] = [
        { id: 'dashboard', label: 'Home', icon: Home },
        { id: 'inventory', label: 'Inventory', icon: Boxes },
        { id: 'requests', label: 'Requests', icon: FileText, badge: pendingRequestsCount },
        { id: 'dispense', label: 'Dispensing', icon: HeartHandshake, badge: pendingRxCount > 0 ? pendingRxCount : undefined },
        { id: 'more', label: 'More', icon: MoreHorizontal, badge: pendingReceiptsCount + pendingRxCount }
    ];

    const moreDrawerItems = navItems.filter(item => !['dashboard', 'inventory', 'requests', 'dispense'].includes(item.id));
    const isMoreTabActive = moreDrawerItems.some(item => item.id === activeTab);

    const lowStockCount = dashboardStats?.lowStockCount || 0;
    const expiryCount = (dashboardStats?.expiredBatches || 0) + (dashboardStats?.nearExpiryBatches || 0);
    const totalAlertsCount = pendingReceiptsCount + lowStockCount + expiryCount + pendingRxCount;

    const handleSelectTab = (tab: PharmacyTab) => {
        onTabChange(tab);
        setMoreSheetOpen(false);
        setTabletSidebarOpen(false);
        setNotificationsOpen(false);
    };

    const renderNavButton = (item: NavItemConfig) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
            <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group cursor-pointer ${
                    isActive
                        ? 'pharmacy-active-nav text-white'
                        : 'text-muted-foreground hover:text-foreground hover:bg-[#EFF5F1] dark:hover:bg-[#193336]'
                }`}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-muted-foreground group-hover:text-[#009B63] dark:group-hover:text-[#00E69A]'}`} />
                    <span className="truncate">{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                    <span
                        className={`px-2 py-0.5 text-[10px] font-black rounded-full shrink-0 ${
                            isActive
                                ? 'bg-white text-[#009B63]'
                                : item.badgeTone === 'amber'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                                : 'bg-[#009B63]/15 text-[#009B63] dark:text-[#00E69A] border border-[#009B63]/25'
                        }`}
                    >
                        {item.badge}
                    </span>
                )}
            </button>
        );
    };
    return (
        <div className="portal-pharmacy flex h-full w-full bg-background text-foreground overflow-hidden select-none font-sans">
            {/* DESKTOP LEFT SIDEBAR (lg+) */}
            <aside className="hidden lg:flex w-68 xl:w-72 bg-card dark:bg-[#101F21] border-r border-border flex-col justify-between shrink-0 h-full z-20">
                <div className="p-5 overflow-y-auto flex-1 custom-scrollbar">
                    <div className="flex items-center gap-3 mb-6 px-1">
                        <img
                            src="/emedics_logo.png"
                            alt="eMEDICS"
                            className="w-10 h-10 object-contain shrink-0 select-none drop-shadow-[0_4px_12px_rgba(0,155,99,0.28)]"
                        />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <h1 className="font-black text-base tracking-tight text-foreground leading-none">eMEDICS</h1>
                                <span className="px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider rounded bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] border border-[#009B63]/25">
                                    PHARMACY
                                </span>
                            </div>
                            <span className="text-[10px] font-bold text-muted-foreground tracking-widest uppercase block mt-1 truncate">
                                City Pharmacy Portal
                            </span>
                        </div>
                    </div>

                    <div className="space-y-5">
                        <div>
                            <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-3 mb-2">
                                Primary Operations
                            </div>
                            <nav className="space-y-1" aria-label="Primary Pharmacy Navigation">
                                {primaryItems.map(renderNavButton)}
                            </nav>
                        </div>

                        <div>
                            <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-3 mb-2">
                                More & Administration
                            </div>
                            <nav className="space-y-1" aria-label="Secondary Pharmacy Navigation">
                                {secondaryItems.map(renderNavButton)}
                            </nav>
                        </div>
                    </div>
                </div>

                <div className="p-4 border-t border-border bg-secondary/50 space-y-2.5">
                    <div className="flex items-center justify-between px-2">
                        <button
                            type="button"
                            onClick={() => {
                                setAccountModalTab('profile');
                                setAccountModalOpen(true);
                            }}
                            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity cursor-pointer group"
                            title="Open My Profile"
                        >
                            <UserAvatar
                                src={profilePhotoUrl}
                                name={userName}
                                portal="pharmacy"
                                size="sm"
                            />
                            <div className="min-w-0">
                                <div className="text-xs font-bold text-foreground truncate group-hover:text-[#009B63] dark:group-hover:text-[#00E69A] transition-colors">{userName}</div>
                                <div className="text-[10px] text-muted-foreground truncate">City Health Office</div>
                            </div>
                        </button>
                        {onLogout && (
                            <button
                                onClick={onLogout}
                                title="Sign Out"
                                className="p-2 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                                <LogOut className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </aside>

            {/* MOBILE / TABLET SLIDE-OVER NAVIGATION DRAWER */}
            {tabletSidebarOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs lg:hidden flex"
                    onClick={() => setTabletSidebarOpen(false)}
                >
                    <div
                        className="w-72 max-w-[85vw] bg-card border-r border-border h-full flex flex-col justify-between shadow-2xl animate-in slide-in-from-left duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="p-5 overflow-y-auto flex-1 custom-scrollbar">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-2.5">
                                    <img src="/emedics_logo.png" alt="eMEDICS" className="w-9 h-9 object-contain shrink-0 select-none" />
                                    <div>
                                        <h2 className="font-black text-sm text-foreground leading-none">eMEDICS</h2>
                                        <p className="text-[10px] font-bold text-[#009B63] dark:text-[#00E69A] uppercase tracking-wider mt-1">
                                            City Pharmacy Portal
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setTabletSidebarOpen(false)}
                                    className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground"
                                    aria-label="Close Navigation Drawer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="space-y-5">
                                <div>
                                    <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-3 mb-2">
                                        Primary Operations
                                    </div>
                                    <nav className="space-y-1">{primaryItems.map(renderNavButton)}</nav>
                                </div>
                                <div>
                                    <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-3 mb-2">
                                        More & Administration
                                    </div>
                                    <nav className="space-y-1">{secondaryItems.map(renderNavButton)}</nav>
                                </div>
                            </div>
                        </div>

                        {onLogout && (
                            <div className="p-4 border-t border-border">
                                <button
                                    onClick={() => {
                                        setTabletSidebarOpen(false);
                                        onLogout();
                                    }}
                                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 font-bold text-xs transition-colors"
                                >
                                    <LogOut className="w-4 h-4" />
                                    <span>Sign Out of Pharmacy</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
            {/* MAIN WORKSPACE COLUMN */}
            <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-background">
                {/* COMPACT MOBILE-FIRST HEADER (Section 4.A) */}
                <header className="h-14 sm:h-16 bg-card/95 dark:bg-[#101F21]/95 backdrop-blur-md border-b border-border px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2 shrink-0 z-30">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <button
                            onClick={() => setTabletSidebarOpen(true)}
                            className="lg:hidden w-9 h-9 rounded-xl hover:bg-secondary flex items-center justify-center text-foreground transition-colors shrink-0 cursor-pointer"
                            aria-label="Open Pharmacy Navigation"
                        >
                            <Menu className="w-5 h-5" />
                        </button>

                        {/* Mobile & Tablet Brand Identity */}
                        <div className="flex lg:hidden items-center gap-2 min-w-0">
                            <img
                                src="/emedics_logo.png"
                                alt="eMEDICS"
                                className="w-8 h-8 object-contain shrink-0 select-none"
                            />
                            <div className="min-w-0 leading-tight">
                                <div className="font-black text-sm sm:text-base tracking-tight text-foreground truncate">
                                    eMEDICS
                                </div>
                                <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                                    CITY PHARMACY PORTAL
                                </div>
                            </div>
                        </div>

                        {/* Desktop Context Header (lg+) */}
                        <div className="hidden lg:block min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-black text-foreground tracking-tight truncate">
                                    {currentItem.label}
                                </h2>
                                <span className="text-xs text-muted-foreground truncate">
                                    — {currentItem.description}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Right: Single Theme Toggle, Dispense CTA, Notifications, User Profile Avatar */}
                    <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                        <button
                            onClick={toggleTheme}
                            className="w-9 h-9 rounded-full bg-[#EFF5F1] dark:bg-[#193336] hover:bg-[#DDF5E9] dark:hover:bg-[#0F3D33] border border-border flex items-center justify-center text-[#009B63] dark:text-[#00E69A] transition-colors cursor-pointer shrink-0"
                            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        >
                            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        </button>

                        {activeTab !== 'dispense' && (
                            <button
                                onClick={() => handleSelectTab('dispense')}
                                className="pharmacy-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 h-9 rounded-full font-bold text-xs cursor-pointer shrink-0"
                            >
                                <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                                <span>Dispense</span>
                            </button>
                        )}

                        {/* Notification Bell */}
                        <div className="relative">
                            <button
                                onClick={() => {
                                    setNotificationsOpen(prev => !prev);
                                    setUserMenuOpen(false);
                                }}
                                className="relative w-9 h-9 rounded-full bg-[#EFF5F1] dark:bg-[#193336] hover:bg-[#DDF5E9] dark:hover:bg-[#0F3D33] border border-border flex items-center justify-center text-foreground transition-colors cursor-pointer"
                                aria-label="Pharmacy Notifications"
                            >
                                <Bell className="w-4 h-4" />
                                {totalAlertsCount > 0 && (
                                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-black flex items-center justify-center border-2 border-card">
                                        {totalAlertsCount > 99 ? '99+' : totalAlertsCount}
                                    </span>
                                )}
                            </button>

                            {notificationsOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setNotificationsOpen(false)} />
                                    <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-24px)] rounded-2xl bg-popover border border-border shadow-2xl z-50 overflow-hidden">
                                        <div className="p-3.5 border-b border-border flex items-center justify-between bg-secondary/50">
                                            <div>
                                                <h3 className="text-xs font-black text-foreground uppercase tracking-wider">Pharmacy Alerts</h3>
                                                <p className="text-[11px] text-muted-foreground">Live inventory, receiving & clinical queue</p>
                                            </div>
                                            {onRefreshStats && (
                                                <button onClick={onRefreshStats} className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors" title="Refresh Alerts">
                                                    <RefreshCw className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>

                                        <div className="p-2.5 space-y-2 max-h-80 overflow-y-auto">
                                            {pendingReceiptsCount > 0 && (
                                                <button onClick={() => handleSelectTab('receive')} className="w-full p-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 flex items-start gap-3 text-left transition-colors cursor-pointer">
                                                    <Truck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-xs font-bold text-foreground">{pendingReceiptsCount} Distribution(s) Awaiting Receipt</div>
                                                        <div className="text-[11px] text-muted-foreground mt-0.5">Verify incoming stock from Central Warehouse</div>
                                                    </div>
                                                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                                                </button>
                                            )}

                                            {pendingRxCount > 0 && (
                                                <button onClick={() => handleSelectTab('prescriptions')} className="w-full p-3 rounded-xl bg-[#3B82F6]/10 hover:bg-[#3B82F6]/15 border border-[#3B82F6]/25 flex items-start gap-3 text-left transition-colors cursor-pointer">
                                                    <ClipboardList className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-xs font-bold text-foreground">{pendingRxCount} Pending e-Prescription(s)</div>
                                                        <div className="text-[11px] text-muted-foreground mt-0.5">Fulfill clinical prescriptions with FEFO batches</div>
                                                    </div>
                                                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                                                </button>
                                            )}

                                            {expiryCount > 0 && (
                                                <button onClick={() => handleSelectTab('inventory')} className="w-full p-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 flex items-start gap-3 text-left transition-colors cursor-pointer">
                                                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-xs font-bold text-foreground">{expiryCount} Expiry Alert Batch(es)</div>
                                                        <div className="text-[11px] text-muted-foreground mt-0.5">{dashboardStats?.expiredBatches || 0} expired • {dashboardStats?.nearExpiryBatches || 0} near expiry</div>
                                                    </div>
                                                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                                                </button>
                                            )}

                                            {lowStockCount > 0 && (
                                                <button onClick={() => handleSelectTab('requests')} className="w-full p-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 flex items-start gap-3 text-left transition-colors cursor-pointer">
                                                    <Boxes className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-xs font-bold text-foreground">{lowStockCount} Low-Stock Medicine(s)</div>
                                                        <div className="text-[11px] text-muted-foreground mt-0.5">Submit a Stock Request to Central Warehouse</div>
                                                    </div>
                                                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                                                </button>
                                            )}

                                            {totalAlertsCount === 0 && (
                                                <div className="py-8 px-4 text-center">
                                                    <PackageCheck className="w-8 h-8 text-[#009B63] mx-auto mb-2 opacity-80" />
                                                    <p className="text-xs font-bold text-foreground">All Pharmacy Systems Clear</p>
                                                    <p className="text-[11px] text-muted-foreground mt-0.5">No pending receipts, low-stock items, or expiry alerts.</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* User Profile Avatar */}
                        <div className="relative">
                            <button
                                onClick={() => {
                                    setUserMenuOpen(prev => !prev);
                                    setNotificationsOpen(false);
                                }}
                                className="cursor-pointer shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[#009B63]/40"
                                aria-label="Pharmacy Account Menu"
                            >
                                <UserAvatar
                                    src={profilePhotoUrl}
                                    name={userName}
                                    portal="pharmacy"
                                    size="sm"
                                    indicator
                                />
                            </button>

                            {userMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-popover border border-border shadow-2xl z-50 overflow-hidden p-2">
                                        <div className="p-3 border-b border-border mb-1.5 flex items-center gap-2.5">
                                            <UserAvatar
                                                src={profilePhotoUrl}
                                                name={userName}
                                                portal="pharmacy"
                                                size="md"
                                            />
                                            <div className="min-w-0">
                                                <div className="text-xs font-black text-foreground truncate">{userName}</div>
                                                <div className="text-[11px] text-muted-foreground truncate">{userEmail}</div>
                                                <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] text-[9px] font-black uppercase tracking-wider">
                                                    <ShieldCheck className="w-3 h-3" />
                                                    <span>City Pharmacy</span>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => {
                                                setUserMenuOpen(false);
                                                setAccountModalTab('profile');
                                                setAccountModalOpen(true);
                                            }}
                                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-foreground hover:bg-[#DDF5E9]/50 dark:hover:bg-[#0F3D33]/40 hover:text-[#009B63] dark:hover:text-[#00E69A] transition-colors cursor-pointer"
                                        >
                                            <User className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
                                            <span>My Profile</span>
                                        </button>

                                        <button
                                            onClick={() => {
                                                setUserMenuOpen(false);
                                                setAccountModalTab('security');
                                                setAccountModalOpen(true);
                                            }}
                                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-foreground hover:bg-[#DDF5E9]/50 dark:hover:bg-[#0F3D33]/40 hover:text-[#009B63] dark:hover:text-[#00E69A] transition-colors cursor-pointer"
                                        >
                                            <Shield className="w-4 h-4 text-[#009B63] dark:text-[#00E69A]" />
                                            <span>Account Security</span>
                                        </button>

                                        <button
                                            onClick={() => {
                                                setUserMenuOpen(false);
                                                handleSelectTab('settings');
                                            }}
                                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-foreground hover:bg-secondary transition-colors cursor-pointer"
                                        >
                                            <Settings className="w-4 h-4 text-muted-foreground" />
                                            <span>Pharmacy Settings</span>
                                        </button>

                                        {onLogout && (
                                            <button
                                                onClick={() => {
                                                    setUserMenuOpen(false);
                                                    onLogout();
                                                }}
                                                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition-colors mt-1 cursor-pointer"
                                            >
                                                <LogOut className="w-4 h-4" />
                                                <span>Sign Out</span>
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </header>

                {/* SCROLLABLE MAIN CONTENT AREA */}
                <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-7 pb-24 lg:pb-8 custom-scrollbar">
                    <div className="max-w-7xl mx-auto">
                        {children}
                    </div>
                </main>
            </div>

            {/* MOBILE BOTTOM NAVIGATION BAR (Section 5 — 5 Destinations Matching Warehouse & BHW) */}
            <nav
                aria-label="Mobile Pharmacy Navigation"
                className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-card/95 dark:bg-[#101F21]/95 backdrop-blur-xl border-t border-border px-2 flex items-center justify-around shadow-[0_-8px_28px_rgba(0,0,0,0.3)] pb-[env(safe-area-inset-bottom)]"
            >
                {mobileBottomTabs.map(tab => {
                    const Icon = tab.icon;
                    const isActive = tab.id === 'more' ? (moreSheetOpen || isMoreTabActive) : activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                if (tab.id === 'more') {
                                    setMoreSheetOpen(prev => !prev);
                                } else {
                                    handleSelectTab(tab.id as PharmacyTab);
                                }
                            }}
                            className="relative flex-1 flex items-center justify-center h-full py-1.5 cursor-pointer select-none active:scale-95 transition-transform"
                        >
                            {isActive ? (
                                <div
                                    className="relative flex flex-col items-center justify-center px-4 py-1.5 rounded-2xl text-white transition-all border border-[#00E69A]/75 shadow-[0_0_22px_rgba(0,201,130,0.45)] hover:brightness-105"
                                    style={{
                                        background: 'linear-gradient(135deg, #00D68F 0%, #009B63 100%)',
                                        boxShadow: '0 4px 14px rgba(0, 155, 99, 0.4)',
                                    }}
                                >
                                    <Icon className="w-4.5 h-4.5 stroke-[2.2] text-white" />
                                    <span className="text-[10px] font-black text-white mt-0.5 leading-none tracking-tight">
                                        {tab.label}
                                    </span>
                                    {tab.badge !== undefined && tab.badge > 0 && (
                                        <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-black flex items-center justify-center border border-card">
                                            {tab.badge > 99 ? '99+' : tab.badge}
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <div className="relative flex flex-col items-center justify-center px-2 py-1 text-muted-foreground hover:text-foreground transition-colors">
                                    <div className="relative">
                                        <Icon className="w-5 h-5 stroke-[1.9]" />
                                        {tab.badge !== undefined && tab.badge > 0 && (
                                            <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-black flex items-center justify-center border border-card">
                                                {tab.badge > 99 ? '99+' : tab.badge}
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-[10px] font-semibold mt-1 leading-none tracking-tight">
                                        {tab.label}
                                    </span>
                                </div>
                            )}
                        </button>
                    );
                })}
            </nav>

            {/* MOBILE "MORE" BOTTOM SHEET */}
            {moreSheetOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs lg:hidden flex flex-col justify-end"
                    onClick={() => setMoreSheetOpen(false)}
                >
                    <div
                        className="bg-card border-t border-border rounded-t-3xl p-4 pb-8 space-y-3 shadow-2xl max-h-[82vh] overflow-y-auto animate-in slide-in-from-bottom duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="w-10 h-1 bg-border rounded-full mx-auto mb-1" />
                        <div className="flex items-center justify-between px-1 pb-2 border-b border-border">
                            <div className="flex items-center gap-2.5">
                                <img src="/emedics_logo.png" alt="eMEDICS" className="w-7 h-7 object-contain" />
                                <div>
                                    <h3 className="text-sm font-black text-foreground">More Pharmacy Modules</h3>
                                    <p className="text-[11px] text-muted-foreground">Receiving, History, Movements, Rx Queue & Settings</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setMoreSheetOpen(false)}
                                className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground"
                                aria-label="Close More Menu"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2">
                            {/* Quick Profile & Security Action on Mobile */}
                            <button
                                onClick={() => {
                                    setMoreSheetOpen(false);
                                    setAccountModalTab('profile');
                                    setAccountModalOpen(true);
                                }}
                                className="w-full flex items-center justify-between p-3 rounded-2xl border border-[#009B63]/30 bg-[#DDF5E9]/50 dark:bg-[#0F3D33]/40 text-foreground hover:bg-[#DDF5E9] transition-all cursor-pointer text-left"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <UserAvatar
                                        src={profilePhotoUrl}
                                        name={userName}
                                        portal="pharmacy"
                                        size="md"
                                    />
                                    <div className="min-w-0">
                                        <div className="font-bold text-sm text-[#009B63] dark:text-[#00E69A] truncate">
                                            My Profile &amp; Security
                                        </div>
                                        <div className="text-xs text-muted-foreground truncate">
                                            {userName} • Change photo &amp; password
                                        </div>
                                    </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-[#009B63] dark:text-[#00E69A] shrink-0" />
                            </button>

                            {moreDrawerItems.map(item => {
                                const Icon = item.icon;
                                const isActive = activeTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => handleSelectTab(item.id)}
                                        className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                                            isActive
                                                ? 'bg-[#DDF5E9] dark:bg-[#0F3D33] border-[#009B63]/40 text-[#009B63] dark:text-[#00E69A]'
                                                : 'bg-secondary/50 border-border text-foreground hover:bg-secondary'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                                isActive ? 'bg-[#009B63] text-white' : 'bg-card text-[#009B63] dark:text-[#00E69A] border border-border'
                                            }`}>
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-sm truncate">{item.label}</div>
                                                <div className="text-xs text-muted-foreground truncate">{item.description}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {item.badge !== undefined && item.badge > 0 && (
                                                <span className="px-2 py-0.5 bg-amber-500 text-slate-950 text-xs font-black rounded-full">
                                                    {item.badge}
                                                </span>
                                            )}
                                            <ChevronRight className="w-4 h-4 text-muted-foreground" />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                            <button
                                onClick={toggleTheme}
                                className="px-3.5 py-2 rounded-xl bg-secondary border border-border text-xs font-bold flex items-center gap-2 text-foreground"
                            >
                                {isDark ? <Sun className="w-4 h-4 text-[#00E69A]" /> : <Moon className="w-4 h-4 text-[#009B63]" />}
                                <span>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                            </button>

                            {onLogout && (
                                <button
                                    onClick={() => {
                                        setMoreSheetOpen(false);
                                        onLogout();
                                    }}
                                    className="px-4 py-2 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 text-xs font-bold flex items-center gap-1.5"
                                >
                                    <LogOut className="w-3.5 h-3.5" />
                                    <span>Sign Out</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* Account Profile & Security Modal */}
            <AccountProfileModal
                isOpen={accountModalOpen}
                onClose={() => setAccountModalOpen(false)}
                portal="pharmacy"
                initialTab={accountModalTab}
                onLogout={onLogout}
                onProfileUpdated={(updated) => {
                    setUserName(updated.fullName);
                    setUserEmail(updated.email || 'pharmacy@emedics.gov.ph');
                    setProfilePhotoUrl(updated.profilePhotoUrl || null);
                }}
            />
        </div>
    );
};