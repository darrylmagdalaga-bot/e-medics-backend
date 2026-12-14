import React, { useState } from 'react';
import {
  Home,
  Boxes,
  FileText,
  Truck,
  Pill,
  BarChart3,
  User,
  Settings,
  Bell,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  MoreHorizontal,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  Sun,
  Moon,
  RefreshCw,
} from 'lucide-react';
import { BhwThemePreference } from './BarangayProfileSettings';

export type BarangayNavTab =
  | 'overview'
  | 'inventory'
  | 'requests'
  | 'receive'
  | 'disburse'
  | 'reports'
  | 'profile'
  | 'settings';

interface BarangayLayoutProps {
  activeTab: BarangayNavTab;
  onTabChange: (tab: BarangayNavTab) => void;
  barangayName: string;
  stationLabel: string;
  userName?: string;
  userRole?: string;
  pendingReceiptsCount: number;
  pendingRequestsCount: number;
  lowStockCount?: number;
  expiryWatchCount?: number;
  theme: BhwThemePreference;
  onThemeChange: (theme: BhwThemePreference) => void;
  onRefreshStats?: () => void;
  onLogout?: () => void;
  children: React.ReactNode;
}

interface NavItemConfig {
  id: BarangayNavTab;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ElementType;
  badge?: number;
  badgeTone?: 'purple' | 'amber' | 'rose';
  group: 'primary' | 'account';
}

export const BarangayLayout: React.FC<BarangayLayoutProps> = ({
  activeTab,
  onTabChange,
  barangayName,
  stationLabel,
  userName,
  userRole = 'Barangay Health Worker',
  pendingReceiptsCount,
  pendingRequestsCount,
  lowStockCount = 0,
  expiryWatchCount = 0,
  theme,
  onThemeChange,
  onRefreshStats,
  onLogout,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => {
    onThemeChange(isDark ? 'light' : 'dark');
  };

  const navItems: NavItemConfig[] = [
    { id: 'overview', label: 'Home Overview', shortLabel: 'Home', description: 'Station overview, pending requests & recent activity', icon: Home, group: 'primary' },
    { id: 'inventory', label: 'Inventory', shortLabel: 'Inventory', description: 'Batch-level stock lots, FEFO sequence & expiry monitoring', icon: Boxes, group: 'primary' },
    { id: 'requests', label: 'Stock Requests', shortLabel: 'Requests', description: 'Requisition replenishment stock from CHO Warehouse', icon: FileText, badge: pendingRequestsCount, badgeTone: 'purple', group: 'primary' },
    { id: 'receive', label: 'Confirm Receipt', shortLabel: 'Receipts', description: 'Verify physical deliveries & confirm warehouse receipts', icon: Truck, badge: pendingReceiptsCount, badgeTone: 'amber', group: 'primary' },
    { id: 'disburse', label: 'Release Medicine', shortLabel: 'Releasing', description: 'FEFO patient medicine release & electronic vouchers', icon: Pill, group: 'primary' },
    { id: 'reports', label: 'Audit & Reports', shortLabel: 'Reports', description: 'Inventory movement ledger, discrepancy audit & exports', icon: BarChart3, group: 'primary' },
    { id: 'profile', label: 'Station Profile', shortLabel: 'Profile', description: 'Authenticated worker identity & station scope', icon: User, group: 'account' },
    { id: 'settings', label: 'Portal Settings', shortLabel: 'Settings', description: 'Appearance theme (Light / Dark / System) & session controls', icon: Settings, group: 'account' },
  ];

  const primaryItems = navItems.filter((item) => item.group === 'primary');
  const accountItems = navItems.filter((item) => item.group === 'account');

  const mobileBottomItems: {
    id: BarangayNavTab | 'more';
    label: string;
    icon: React.ElementType;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Home', icon: Home },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'requests', label: 'Requests', icon: FileText, badge: pendingRequestsCount > 0 ? pendingRequestsCount : undefined },
    { id: 'disburse', label: 'Releasing', icon: Pill },
    { id: 'more', label: 'More', icon: MoreHorizontal, badge: pendingReceiptsCount > 0 ? pendingReceiptsCount : undefined },
  ];

  const mobileMoreItems = [navItems[3], navItems[5], navItems[6], navItems[7]];
  const activeItem = navItems.find((n) => n.id === activeTab) || navItems[0];
  const totalAlertsCount = pendingReceiptsCount + lowStockCount + expiryWatchCount;
  const isMoreTabActive = mobileMoreItems.some((m) => m.id === activeTab);

  const initials =
    (userName || 'ME')
      .split(/[\s,()]+/)
      .filter((p) => p && p.toUpperCase() !== 'BHW')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ME';

  const handleSelectTab = (tab: BarangayNavTab) => {
    onTabChange(tab);
    setDrawerOpen(false);
    setMobileMoreOpen(false);
    setNotificationsOpen(false);
    setUserMenuOpen(false);
  };

  const renderDesktopSidebarButton = (item: NavItemConfig) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelectTab(item.id)}
        title={sidebarCollapsed ? item.label : undefined}
        className={`w-full flex items-center ${
          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        } py-2.5 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
          isActive
            ? 'bg-gradient-to-r from-[#A100FF] to-[#B52AFF] text-white shadow-[0_0_20px_rgba(161,0,255,0.28)]'
            : 'text-[#514361] dark:text-[#D6C6E8] hover:text-[#180C25] dark:hover:text-white hover:bg-[#EBD5FF]/60 dark:hover:bg-[#20102F]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
        </div>
        {!sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
          <span
            className={`px-2 py-0.5 text-[10px] font-black rounded-full shrink-0 ${
              isActive ? 'bg-white text-[#8A00D4]' : 'bg-[#FF3864] text-white'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };
  return (
    <div className="portal-bhw flex h-full w-full bg-background text-foreground overflow-hidden select-none font-sans">
      {/* DESKTOP PERSISTENT SIDEBAR (lg+) */}
      <aside
        aria-label="Barangay Portal Sidebar Navigation"
        className={`hidden lg:flex flex-col justify-between shrink-0 h-full z-20 transition-all duration-200 bg-[#F1EAF8] dark:bg-[#10071C] border-r border-[#E7D9F3] dark:border-[#38204F] ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64 xl:w-72'
        }`}
      >
        <div className="p-4 overflow-y-auto flex-1 custom-scrollbar space-y-5">
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between'} gap-2 pt-1 px-1`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/emedics_logo.png"
                alt="eMEDICS"
                className="w-9 h-9 object-contain shrink-0 select-none drop-shadow-[0_3px_10px_rgba(161,0,255,0.35)]"
              />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <h1 className="font-black text-base tracking-tight text-foreground leading-none">
                    eMEDICS
                  </h1>
                  <span className="text-[10px] font-bold text-[#8A00D4] dark:text-[#D66BFF] uppercase tracking-widest block mt-1 truncate">
                    BHW PORTAL
                  </span>
                </div>
              )}
            </div>

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#EBD5FF]/50 dark:hover:bg-[#20102F] transition-colors cursor-pointer"
                title="Collapse Sidebar"
                aria-label="Collapse Sidebar"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="w-full flex justify-center p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#EBD5FF]/50 dark:hover:bg-[#20102F] transition-colors cursor-pointer"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {!sidebarCollapsed && (
            <div className="p-3 rounded-xl bg-card border border-border space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8A00D4] dark:text-[#D66BFF]">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>Assigned Station</span>
              </div>
              <div className="text-xs font-bold text-foreground truncate">{stationLabel}</div>
              <div className="flex items-center gap-1.5 text-[10px] text-[#00D6A0] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00D6A0]" />
                <span>Active • Server-Isolated</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            {!sidebarCollapsed && (
              <div className="px-2 text-[10px] font-black uppercase tracking-widest text-[#81728F] dark:text-[#A18DB8]">
                Station Operations
              </div>
            )}
            <nav className="space-y-1">{primaryItems.map(renderDesktopSidebarButton)}</nav>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-border">
            {!sidebarCollapsed && (
              <div className="px-2 text-[10px] font-black uppercase tracking-widest text-[#81728F] dark:text-[#A18DB8]">
                Account & System
              </div>
            )}
            <nav className="space-y-1">{accountItems.map(renderDesktopSidebarButton)}</nav>
          </div>
        </div>

        <div className="p-3.5 border-t border-border bg-card/50">
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between'} gap-2`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#EBD5FF] dark:bg-[#20102F] border border-[#8A00D4]/30 dark:border-[#D66BFF]/40 flex items-center justify-center text-[#8A00D4] dark:text-white font-black text-xs shrink-0">
                {initials}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{userName || 'BHW Officer'}</div>
                  <div className="text-[10px] text-muted-foreground truncate">Brgy. {barangayName}</div>
                </div>
              )}
            </div>
            {!sidebarCollapsed && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="p-2 rounded-lg text-muted-foreground hover:text-[#FF3864] hover:bg-[#FF3864]/10 transition-colors cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* MOBILE / TABLET SLIDE-OVER DRAWER */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs lg:hidden flex"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="relative w-72 max-w-[85vw] bg-card border-r border-border flex flex-col justify-between h-full z-10 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 overflow-y-auto flex-1 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src="/emedics_logo.png" alt="eMEDICS" className="w-8 h-8 object-contain shrink-0 select-none" />
                  <div className="min-w-0">
                    <h2 className="font-black text-sm text-foreground leading-none">eMEDICS</h2>
                    <span className="text-[10px] font-bold text-[#8A00D4] dark:text-[#D66BFF] uppercase tracking-wider truncate block mt-1">
                      BHW PORTAL • {barangayName}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground"
                  aria-label="Close Navigation Drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Station Operations
                </div>
                {primaryItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                        isActive
                          ? 'bg-gradient-to-r from-[#A100FF] to-[#B52AFF] text-white shadow-[0_0_16px_rgba(161,0,255,0.28)]'
                          : 'text-foreground hover:bg-secondary'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </div>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FF3864] text-white">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 pt-2 border-t border-border">
                <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Account & Settings
                </div>
                {accountItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                        isActive
                          ? 'bg-gradient-to-r from-[#A100FF] to-[#B52AFF] text-white'
                          : 'text-foreground hover:bg-secondary'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {onLogout && (
              <div className="p-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onLogout();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#FF3864]/12 hover:bg-[#FF3864]/20 text-[#FF3864] border border-[#FF3864]/25 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
      {/* MAIN WORKSPACE COLUMN */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-background">
        {/* TOP APPLICATION HEADER (Section 5 & Reference Image) */}
        <header className="h-14 sm:h-16 bg-[#F1EAF8]/95 dark:bg-[#10071C]/95 backdrop-blur-md border-b border-[#E7D9F3] dark:border-[#38204F] px-3 sm:px-5 lg:px-7 flex items-center justify-between gap-2 shrink-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl hover:bg-card/60 flex items-center justify-center text-foreground transition-colors shrink-0 cursor-pointer"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex lg:hidden items-center gap-2 min-w-0">
              <img src="/emedics_logo.png" alt="eMEDICS" className="w-8 h-8 object-contain shrink-0 select-none" />
              <div className="leading-tight min-w-0">
                <span className="font-black text-sm sm:text-base tracking-tight text-foreground block truncate">
                  eMEDICS
                </span>
                <span className="text-[9.5px] sm:text-[10px] text-[#8A00D4] dark:text-[#D66BFF] font-bold uppercase tracking-wider block truncate">
                  BHW PORTAL
                </span>
              </div>
            </div>

            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <h2 className="text-base font-black text-foreground tracking-tight truncate">
                {activeItem.label}
              </h2>
              <span className="text-xs text-muted-foreground truncate">
                — {activeItem.description}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-full bg-card dark:bg-[#160B24] border border-border hover:border-[#A100FF] flex items-center justify-center text-[#8A00D4] dark:text-[#D66BFF] transition-colors cursor-pointer shrink-0"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {activeTab !== 'disburse' && (
              <button
                type="button"
                onClick={() => handleSelectTab('disburse')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 h-9 rounded-full bg-gradient-to-r from-[#A100FF] to-[#B52AFF] hover:from-[#B52AFF] hover:to-[#C74BFF] text-white font-bold text-xs shadow-[0_0_18px_rgba(161,0,255,0.35)] border border-[#EA55FF]/40 transition-all cursor-pointer shrink-0"
              >
                <Pill className="w-3.5 h-3.5 shrink-0" />
                <span>Release</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((p) => !p);
                  setUserMenuOpen(false);
                }}
                className="relative w-9 h-9 rounded-full bg-card dark:bg-[#160B24] border border-border hover:border-[#A100FF] flex items-center justify-center text-foreground transition-colors cursor-pointer"
                aria-label="Station Notifications"
              >
                <Bell className="w-4 h-4" />
                {totalAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3864] text-white text-[10px] font-black flex items-center justify-center border-2 border-[#10071C]">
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
                        <h3 className="text-xs font-black text-foreground uppercase tracking-wider">Station Alerts</h3>
                        <p className="text-[11px] text-muted-foreground">{stationLabel}</p>
                      </div>
                      {onRefreshStats && (
                        <button
                          type="button"
                          onClick={onRefreshStats}
                          className="p-1.5 rounded-lg hover:bg-card text-muted-foreground hover:text-foreground transition-colors"
                          title="Refresh Alerts"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="p-2.5 space-y-2 max-h-80 overflow-y-auto">
                      {pendingReceiptsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSelectTab('receive')}
                          className="w-full p-3 rounded-xl bg-[#FFB020]/12 hover:bg-[#FFB020]/20 border border-[#FFB020]/30 flex items-start gap-3 text-left transition-colors cursor-pointer"
                        >
                          <Truck className="w-4 h-4 text-[#FFB020] shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-foreground">
                              {pendingReceiptsCount} Delivery Receipt(s) Awaiting Confirmation
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              Verify incoming stock from CHO Central Warehouse
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                        </button>
                      )}

                      {expiryWatchCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSelectTab('inventory')}
                          className="w-full p-3 rounded-xl bg-[#FF3864]/12 hover:bg-[#FF3864]/20 border border-[#FF3864]/30 flex items-start gap-3 text-left transition-colors cursor-pointer"
                        >
                          <AlertTriangle className="w-4 h-4 text-[#FF3864] shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-foreground">
                              {expiryWatchCount} Batch(es) on Expiry Watch
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              Review FEFO priority & blocked expired stock
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                        </button>
                      )}

                      {lowStockCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSelectTab('requests')}
                          className="w-full p-3 rounded-xl bg-[#A100FF]/15 hover:bg-[#A100FF]/25 border border-[#D66BFF]/35 flex items-start gap-3 text-left transition-colors cursor-pointer"
                        >
                          <Boxes className="w-4 h-4 text-[#D66BFF] shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-foreground">
                              {lowStockCount} Low-Stock Medicine(s)
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              Submit a replenishment request to CHO Warehouse
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-center" />
                        </button>
                      )}

                      {totalAlertsCount === 0 && (
                        <div className="py-8 px-4 text-center">
                          <ShieldCheck className="w-8 h-8 text-[#00D6A0] mx-auto mb-2" />
                          <p className="text-xs font-bold text-foreground">All Station Systems Clear</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            No pending deliveries, low stock, or expiry alerts.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((p) => !p);
                  setNotificationsOpen(false);
                }}
                className="w-9 h-9 rounded-full bg-[#EBD5FF] dark:bg-[#20102F] border border-[#8A00D4]/30 dark:border-[#D66BFF]/45 flex items-center justify-center text-[#8A00D4] dark:text-white font-black text-xs cursor-pointer shrink-0"
                aria-label="User Profile Menu"
              >
                {initials}
              </button>

              {userMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-popover border border-border shadow-2xl z-50 overflow-hidden p-2">
                    <div className="p-3 border-b border-border mb-1.5">
                      <div className="text-xs font-black text-foreground truncate">{userName || 'BHW Officer'}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{stationLabel}</div>
                      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EBD5FF] dark:bg-[#2A1240] text-[#8A00D4] dark:text-[#D66BFF] text-[10px] font-bold">
                        <ShieldCheck className="w-3 h-3" />
                        <span>{userRole}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectTab('profile')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-foreground hover:bg-secondary transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4 text-muted-foreground" />
                      <span>Station Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectTab('settings')}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-foreground hover:bg-secondary transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-muted-foreground" />
                      <span>Portal Settings</span>
                    </button>

                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#FF3864] hover:bg-[#FF3864]/10 transition-colors mt-1 cursor-pointer"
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

      {/* FIXED BOTTOM NAVIGATION BAR (Section 12 & Reference) */}
      <nav
        aria-label="Mobile BHW Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[68px] bg-[#F1EAF8]/95 dark:bg-[#10071C]/95 backdrop-blur-xl border-t border-[#E7D9F3] dark:border-[#38204F] px-2 flex items-center justify-around shadow-[0_-8px_28px_rgba(0,0,0,0.45)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {mobileBottomItems.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            tab.id === 'more'
              ? mobileMoreOpen || isMoreTabActive
              : activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'more') {
                  setMobileMoreOpen((p) => !p);
                } else {
                  handleSelectTab(tab.id as BarangayNavTab);
                }
              }}
              className="relative flex-1 flex items-center justify-center h-full py-1.5 cursor-pointer select-none active:scale-95 transition-transform"
            >
              {isActive ? (
                <div className="relative flex flex-col items-center justify-center px-4 py-1.5 rounded-2xl bg-gradient-to-b from-[#B52AFF] to-[#7B00CC] border border-[#EA55FF]/75 text-white shadow-[0_0_22px_rgba(161,0,255,0.5)] hover:brightness-105 transition-all">
                  <Icon className="w-4.5 h-4.5 stroke-[2.2] text-white" />
                  <span className="text-[10px] font-black text-white mt-0.5 leading-none tracking-tight">
                    {tab.label}
                  </span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF3864] text-white text-[9px] font-black flex items-center justify-center border border-[#10071C]">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
              ) : (
                <div className="relative flex flex-col items-center justify-center px-2 py-1 text-muted-foreground hover:text-foreground transition-colors">
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {tab.badge !== undefined && tab.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF3864] text-white text-[9px] font-black flex items-center justify-center border border-[#10071C]">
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
      {mobileMoreOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs lg:hidden flex flex-col justify-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="bg-popover border-t border-border rounded-t-3xl p-4 pb-8 space-y-3 shadow-2xl max-h-[82vh] overflow-y-auto animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-1" />
            <div className="flex items-center justify-between px-1 pb-2 border-b border-border">
              <div className="flex items-center gap-2.5">
                <img src="/emedics_logo.png" alt="eMEDICS" className="w-7 h-7 object-contain" />
                <div>
                  <h3 className="text-sm font-black text-foreground">More Station Modules</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Confirm Receipts, Reports, Profile & Settings
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="Close More Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {mobileMoreItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#2A1240] border-[#D66BFF] text-white shadow-[0_0_16px_rgba(161,0,255,0.25)]'
                        : 'bg-card border-border text-foreground hover:bg-secondary'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#A100FF] text-white'
                            : 'bg-secondary text-[#8A00D4] dark:text-[#D66BFF] border border-border'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{item.label}</div>
                        <div className="text-xs text-muted-foreground truncate">{item.description}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="px-2 py-0.5 bg-[#FF3864] text-white text-xs font-black rounded-full">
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
                type="button"
                onClick={toggleTheme}
                className="px-3.5 py-2 rounded-xl bg-secondary border border-border text-xs font-bold flex items-center gap-2 text-foreground"
              >
                {isDark ? <Sun className="w-4 h-4 text-[#D66BFF]" /> : <Moon className="w-4 h-4 text-[#8A00D4]" />}
                <span>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    onLogout();
                  }}
                  className="px-4 py-2 rounded-xl bg-[#FF3864]/12 text-[#FF3864] border border-[#FF3864]/25 text-xs font-bold flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};