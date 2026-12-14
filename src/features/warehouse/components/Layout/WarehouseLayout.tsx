import React, { useState, useEffect, useCallback } from 'react';
import {
  Menu, X, Package, LayoutDashboard, Truck, LogOut, ArrowUpRight,
  FileText, Search, Sun, Moon, Settings, Database,
  MapPin, Archive, Activity, ShieldCheck, ClipboardCheck, MoreHorizontal,
  ChevronRight, ChevronLeft, Layers, Tag, Building2, BarChart3, Home,
  User, Shield
} from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { motion, AnimatePresence } from 'motion/react';
import { WarehouseNotificationBell } from './WarehouseNotificationBell';
import { API_URL } from '../../../../app/api-config';
import { UserAvatar, AccountProfileModal } from '../../../account';

interface WarehouseLayoutProps {
  children: React.ReactNode;
  onLogout: () => void;
  activeView: string;
  onNavigate: (view: string) => void;
}

export function WarehouseLayout({ children, onLogout, activeView, onNavigate }: WarehouseLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [pendingRequestsBadge, setPendingRequestsBadge] = useState(0);
  const [activeDistributionsBadge, setActiveDistributionsBadge] = useState(0);

  const [userName, setUserName] = useState<string>(() => (
    typeof window !== 'undefined'
      ? (localStorage.getItem('pharma_fullName') || localStorage.getItem('pharma_userName') || 'Warehouse Admin')
      : 'Warehouse Admin'
  ));
  const [userEmail, setUserEmail] = useState<string>(() => (
    typeof window !== 'undefined'
      ? (localStorage.getItem('pharma_userEmail') || 'warehouse@emedics.gov.ph')
      : 'warehouse@emedics.gov.ph'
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

  // Initialize theme from localStorage ('warehouse_theme' / 'emedics-theme') or default to dark
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('warehouse_theme') || localStorage.getItem('emedics-theme');
      if (stored === 'light' || stored === 'dark') return stored;
    }
    return 'dark';
  });

  // Apply and persist theme class
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    localStorage.setItem('warehouse_theme', theme);
    localStorage.setItem('emedics-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Fetch live badge counts for Stock Requests & Active Distributions
  const loadNavBadges = useCallback(async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const token = sessionStorage.getItem('token') || localStorage.getItem('token');
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [reqsRes, distRes] = await Promise.all([
        fetch(`${API_URL}/api/warehouse/stock-requests`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/warehouse/distributions`, { headers }).catch(() => null),
      ]);
      const reqs = reqsRes && reqsRes.ok ? await reqsRes.json() : [];
      const dists = distRes && distRes.ok ? await distRes.json() : [];

      if (Array.isArray(reqs)) {
        const pending = reqs.filter((r: any) => {
          const st = r.Status || r.status;
          return st === 'Submitted' || st === 'Pending' || st === 'Under Review';
        }).length;
        setPendingRequestsBadge(pending);
      }
      if (Array.isArray(dists)) {
        const active = dists.filter((d: any) => {
          const st = d.Status || d.status;
          return st === 'Issued' || st === 'Draft';
        }).length;
        setActiveDistributionsBadge(active);
      }
    } catch {
      // Non-blocking badge fetch
    }
  }, []);

  useEffect(() => {
    loadNavBadges();
  }, [loadNavBadges, activeView]);

  const navGroups = [
    {
      label: 'OVERVIEW',
      items: [
        { id: 'dashboard', label: 'Dashboard', desc: 'Real-time warehouse KPIs, alerts & quick actions', icon: LayoutDashboard },
      ]
    },
    {
      label: 'INVENTORY MANAGEMENT',
      items: [
        { id: 'inventory', label: 'Batch Inventory', desc: 'FEFO batch stock, expiry dates & valuations', icon: Archive },
        { id: 'medicines', label: 'Medicines', desc: 'Master medicine catalog & formulations', icon: Database },
        { id: 'procurement-prices', label: 'Procurement Prices', desc: 'Approved bidding prices & cost history', icon: Tag },
        { id: 'categories', label: 'Medicine Categories', desc: 'Therapeutic & pharmacological classifications', icon: Layers },
        { id: 'units', label: 'Medicine Units', desc: 'Dispensing & packaging units of measure', icon: Tag },
        { id: 'suppliers', label: 'Suppliers', desc: 'Accredited pharmaceutical vendors & distributors', icon: Building2 },
      ]
    },
    {
      label: 'OPERATIONS',
      items: [
        { id: 'receiving', label: 'Inventory Receipt (Receiving)', desc: 'Record supplier deliveries & batch intake', icon: Truck },
        { id: 'stock-requests', label: 'Stock Requests', desc: 'Review & approve Pharmacy and BHW requests', icon: FileText, badge: pendingRequestsBadge, badgeTone: 'amber' as const },
        { id: 'distribution', label: 'Stock Distribution', desc: 'FEFO batch allocation & facility issuance', icon: ArrowUpRight, badge: activeDistributionsBadge, badgeTone: 'blue' as const },
        { id: 'physical-count', label: 'Physical Inventory Count', desc: 'Guided count sessions & variance verification', icon: ClipboardCheck },
        { id: 'reconciliation', label: 'Inventory Reconciliation', desc: 'System vs physical balance & discrepancy audit', icon: ShieldCheck },
        { id: 'traceability', label: 'Inventory Movements', desc: 'Immutable batch ledger & chain-of-custody history', icon: Activity },
      ]
    },
    {
      label: 'INSIGHTS & SETTINGS',
      items: [
        { id: 'reports', label: 'Warehouse Reports', desc: 'Official CHO supply-chain reports & exports', icon: BarChart3 },
        { id: 'administration', label: 'Settings & Administration', desc: 'Warehouse facility settings & system policies', icon: Settings },
      ]
    }
  ];

  const allItems = navGroups.flatMap(g => g.items);
  const currentItem = allItems.find(i => i.id === activeView) || allItems[0];

  // Primary Mobile Bottom Navigation (5 destinations matching Pharmacy reference)
  const mobileBottomNav = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'stock-requests', label: 'Requests', icon: FileText, badge: pendingRequestsBadge },
    { id: 'distribution', label: 'Distribution', icon: ArrowUpRight, badge: activeDistributionsBadge },
  ];

  // Secondary items inside the "More" bottom sheet
  const moreOperationsItems = [
    { id: 'receiving', label: 'Inventory Receipt (Receiving)', desc: 'Record supplier deliveries & batch intake', icon: Truck },
    { id: 'physical-count', label: 'Physical Inventory Count', desc: 'Guided count sessions & verified stock adjustments', icon: ClipboardCheck },
    { id: 'reconciliation', label: 'Inventory Reconciliation', desc: 'Investigate discrepancies & balance variances', icon: ShieldCheck },
    { id: 'traceability', label: 'Inventory Movements', desc: 'Immutable batch ledger & chain-of-custody audit', icon: Activity },
    { id: 'reports', label: 'Warehouse Reports', desc: 'Stock, expiry, movement & distribution reports', icon: BarChart3 },
    { id: 'administration', label: 'Settings & Administration', desc: 'Warehouse configuration & administration', icon: Settings },
  ];

  const moreMasterDataItems = [
    { id: 'medicines', label: 'Medicines', icon: Database },
    { id: 'procurement-prices', label: 'Procurement Prices', icon: Tag },
    { id: 'categories', label: 'Medicine Categories', icon: Layers },
    { id: 'units', label: 'Medicine Units', icon: Tag },
    { id: 'suppliers', label: 'Suppliers', icon: Building2 },
  ];

  const isMoreViewActive = ![
    'dashboard',
    'inventory',
    'stock-requests',
    'distribution',
  ].includes(activeView);

  const handleNav = (id: string) => {
    onNavigate(id);
    setIsSidebarOpen(false);
    setIsMoreOpen(false);
    setIsProfileOpen(false);
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    if (q) {
      sessionStorage.setItem('warehouse_pending_search', q);
      window.dispatchEvent(new CustomEvent('warehouse-global-search', { detail: q }));
      if (activeView !== 'inventory') {
        handleNav('inventory');
      }
    }
  };

  return (
    <div className="portal-warehouse flex h-screen h-[100dvh] w-full bg-background text-foreground overflow-hidden font-sans">
      {/* Mobile / Tablet Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar (Slide-over Drawer on Mobile/Tablet, Fixed/Collapsible on Desktop) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 bg-card dark:bg-[#0D1B30] border-r border-border transform transition-all duration-200 lg:relative lg:translate-x-0 flex flex-col shrink-0',
          isDesktopCollapsed ? 'lg:w-20' : 'w-72',
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Floating Desktop Collapse/Expand Handle on Right Edge */}
        <button
          type="button"
          onClick={() => setIsDesktopCollapsed(prev => !prev)}
          className="hidden lg:flex absolute -right-3.5 top-4.5 z-50 w-7 h-7 rounded-full bg-card dark:bg-[#14243A] hover:bg-[#EEF4FF] dark:hover:bg-[#1B304C] border border-border shadow-md items-center justify-center text-muted-foreground hover:text-[#0878FF] dark:hover:text-[#16B8FF] transition-colors cursor-pointer"
          title={isDesktopCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={isDesktopCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {isDesktopCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>

        {/* Brand Header */}
        <div
          className={cn(
            'flex items-center h-14 sm:h-16 border-b border-border shrink-0',
            isDesktopCollapsed ? 'lg:justify-center lg:px-2 px-4 justify-between' : 'justify-between px-4 lg:px-5'
          )}
        >
          <div className={cn('flex items-center gap-3 min-w-0', isDesktopCollapsed && 'lg:justify-center')}>
            <img
              src="/emedics_logo.png"
              alt="eMEDICS"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0 select-none drop-shadow-[0_4px_12px_rgba(22,184,255,0.32)]"
            />
            {!isDesktopCollapsed && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="font-black text-base tracking-tight text-foreground leading-none whitespace-nowrap">
                    eMEDICS
                  </h2>
                  <span className="text-[9px] font-black uppercase tracking-wider text-[#0878FF] dark:text-[#16B8FF] bg-[#E6F1FF] dark:bg-[#0878FF]/18 border border-[#0878FF]/30 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 leading-none">
                    WAREHOUSE
                  </span>
                </div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 truncate">
                  CHO Central Supply
                </p>
              </div>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close Sidebar"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Sidebar Nav Items */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5 custom-scrollbar" aria-label="Warehouse Sidebar Navigation">
          {navGroups.map((group, groupIdx) => (
            <div key={groupIdx}>
              {!isDesktopCollapsed && (
                <h3 className="px-3 text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1.5">
                  {group.label}
                </h3>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const isActive = activeView === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      title={isDesktopCollapsed ? item.label : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl text-xs font-bold transition-all text-left group cursor-pointer',
                        isDesktopCollapsed
                          ? 'lg:w-11 lg:h-11 lg:mx-auto lg:p-0 lg:justify-center w-full justify-between px-3 py-2.5'
                          : 'w-full justify-between px-3 py-2.5',
                        isActive
                          ? 'bg-[#0878FF] text-white shadow-[0_4px_14px_rgba(8,120,255,0.28)]'
                          : 'text-muted-foreground hover:bg-[#EEF4FF] dark:hover:bg-[#1B304C] hover:text-foreground'
                      )}
                    >
                      <div className={cn('flex items-center gap-3 min-w-0', isDesktopCollapsed && 'lg:justify-center lg:w-full')}>
                        <Icon
                          className={cn(
                            'w-4 h-4 transition-colors shrink-0',
                            isActive
                              ? 'text-white'
                              : 'text-muted-foreground group-hover:text-[#0878FF] dark:group-hover:text-[#16B8FF]'
                          )}
                        />
                        {!isDesktopCollapsed && <span className="truncate">{item.label}</span>}
                      </div>

                      {!isDesktopCollapsed && item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={cn(
                            'px-2 py-0.5 text-[10px] font-black rounded-full shrink-0',
                            isActive
                              ? 'bg-white text-[#0878FF]'
                              : item.badgeTone === 'amber'
                              ? 'bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30'
                              : 'bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/30'
                          )}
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

        {/* Sidebar Footer: Facility Badge + User Card + Sign Out */}
        <div className="p-3.5 border-t border-border shrink-0 bg-secondary/40 dark:bg-[#061426]/60 space-y-2">
          {!isDesktopCollapsed && (
            <div className="px-3 py-2 rounded-xl bg-card dark:bg-[#14243A] border border-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF] shrink-0" />
                <span className="text-[11px] font-bold text-foreground truncate">CHO Warehouse</span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-[#00C99A]/15 text-[#00C99A] border border-[#00C99A]/30 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00C99A]" />
                Active
              </span>
            </div>
          )}

          <div className={cn('flex items-center gap-2 px-1', isDesktopCollapsed ? 'lg:flex-col lg:justify-center justify-between' : 'justify-between')}>
            <button
              type="button"
              onClick={() => {
                setAccountModalTab('profile');
                setAccountModalOpen(true);
              }}
              className={cn(
                'flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer group',
                isDesktopCollapsed && 'justify-center'
              )}
              title="Open My Profile"
            >
              <UserAvatar
                src={profilePhotoUrl}
                name={userName}
                portal="warehouse"
                size="sm"
              />
              {!isDesktopCollapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate group-hover:text-[#0878FF] dark:group-hover:text-[#16B8FF] transition-colors">{userName}</p>
                  <p className="text-[10px] text-muted-foreground truncate">City Health Office</p>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-lg text-muted-foreground hover:text-[#F04452] hover:bg-[#F04452]/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative bg-background">
        {/* Compact Top Header (Following Pharmacy & BHW Reference Design) */}
        <header className="h-14 sm:h-16 bg-card/95 dark:bg-[#0D1B30]/95 backdrop-blur-md border-b border-border flex items-center justify-between px-3 sm:px-5 lg:px-8 shrink-0 z-30 sticky top-0">
          <div className="flex items-center gap-2 sm:gap-3.5 flex-1 min-w-0">
            {/* Hamburger Menu on Mobile/Tablet */}
            <button
              type="button"
              className="lg:hidden shrink-0 h-9 w-9 rounded-xl hover:bg-secondary dark:hover:bg-[#1B304C] flex items-center justify-center text-foreground transition-colors cursor-pointer"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open Navigation Drawer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Mobile & Tablet Brand Identity (Matches Pharmacy & BHW Portals) */}
            <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
              <img
                src="/emedics_logo.png"
                alt="eMEDICS"
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0 select-none drop-shadow-[0_2px_8px_rgba(22,184,255,0.35)]"
              />
              <div className="leading-tight whitespace-nowrap">
                <div className="font-black text-xs sm:text-sm tracking-tight text-foreground">
                  eMEDICS
                </div>
                <div className="text-[8px] sm:text-[9.5px] font-bold uppercase tracking-normal sm:tracking-wider text-[#0878FF] dark:text-[#16B8FF]">
                  CHO WAREHOUSE
                </div>
              </div>
            </div>

            {/* Desktop Context Title & Global Search (lg+) */}
            <div className="hidden lg:flex items-center gap-4 flex-1 min-w-0">
              <div className="min-w-0 shrink-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black text-foreground tracking-tight truncate">
                    {currentItem.label}
                  </h2>
                  <span className="hidden 2xl:inline text-xs text-muted-foreground truncate">
                    — {currentItem.desc}
                  </span>
                </div>
              </div>

              <form onSubmit={handleGlobalSearchSubmit} className="relative flex-1 max-w-xs xl:max-w-sm ml-auto mr-2">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  value={globalSearch}
                  onChange={e => setGlobalSearch(e.target.value)}
                  placeholder="Search batches or medicines..."
                  className="pl-9 h-9 text-xs bg-secondary/70 dark:bg-[#14243A] border-border focus:border-[#0878FF] rounded-full w-full transition-all"
                />
              </form>
            </div>
          </div>

          {/* Right Toolbar Controls */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {/* Desktop Current Facility Indicator */}
            <div className="hidden xl:flex items-center gap-1.5 bg-secondary dark:bg-[#14243A] border border-border rounded-full px-3 py-1.5 text-xs">
              <MapPin className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF]" />
              <span className="text-foreground font-bold">CHO Warehouse</span>
              <span className="w-2 h-2 rounded-full bg-[#00C99A] ml-0.5" title="Facility Active" />
            </div>

            {/* Theme Switcher Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-secondary dark:bg-[#14243A] hover:bg-accent/50 dark:hover:bg-[#1B304C] border border-border flex items-center justify-center text-[#0878FF] dark:text-[#16B8FF] transition-colors cursor-pointer shrink-0"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Primary Header Action Pill (Matches Pharmacy "Dispense" & BHW "Release") */}
            {activeView !== 'receiving' && (
              <button
                type="button"
                onClick={() => handleNav('receiving')}
                className="warehouse-btn-primary inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 h-8 sm:h-9 rounded-full font-bold text-[11px] sm:text-xs cursor-pointer shrink-0"
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[390px]:inline">Receive</span>
              </button>
            )}

            {/* Notifications Bell with Unread Count */}
            <WarehouseNotificationBell onNavigate={handleNav} />

            {/* User Profile Avatar & Dropdown */}
            <div className="relative">
              <button
                type="button"
                className="cursor-pointer shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[#0878FF]/40"
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                aria-label="Warehouse Admin Profile Menu"
              >
                <UserAvatar
                  src={profilePhotoUrl}
                  name={userName}
                  portal="warehouse"
                  size="sm"
                  indicator
                />
              </button>

              <AnimatePresence>
                {isProfileOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsProfileOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      className="absolute right-0 mt-2 w-64 bg-popover border border-border rounded-2xl shadow-2xl py-2 z-50 text-left overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-border bg-secondary/40 flex items-center gap-2.5">
                        <UserAvatar
                          src={profilePhotoUrl}
                          name={userName}
                          portal="warehouse"
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-foreground truncate">{userName}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{userEmail}</p>
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#E6F1FF] dark:bg-[#14243A] text-[#0878FF] dark:text-[#16B8FF] text-[9px] font-black uppercase tracking-wider">
                            <ShieldCheck className="w-3 h-3" />
                            <span>CHO Central Supply</span>
                          </div>
                        </div>
                      </div>
                      <div className="p-1.5 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileOpen(false);
                            setAccountModalTab('profile');
                            setAccountModalOpen(true);
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl hover:bg-[#E6F1FF]/60 dark:hover:bg-[#14243A] hover:text-[#0878FF] dark:hover:text-[#16B8FF] text-foreground flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <User className="w-4 h-4 text-[#0878FF] dark:text-[#16B8FF]" /> My Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileOpen(false);
                            setAccountModalTab('security');
                            setAccountModalOpen(true);
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl hover:bg-[#E6F1FF]/60 dark:hover:bg-[#14243A] hover:text-[#0878FF] dark:hover:text-[#16B8FF] text-foreground flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <Shield className="w-4 h-4 text-[#0878FF] dark:text-[#16B8FF]" /> Account Security
                        </button>
                        <div className="my-1 border-t border-border" />
                        <button
                          type="button"
                          onClick={() => handleNav('inventory')}
                          className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl hover:bg-secondary dark:hover:bg-[#14243A] text-foreground flex items-center gap-2.5 cursor-pointer"
                        >
                          <Archive className="w-4 h-4 text-[#0878FF] dark:text-[#16B8FF]" /> Batch Inventory
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNav('reports')}
                          className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl hover:bg-secondary dark:hover:bg-[#14243A] text-foreground flex items-center gap-2.5 cursor-pointer"
                        >
                          <BarChart3 className="w-4 h-4 text-[#0878FF] dark:text-[#16B8FF]" /> Warehouse Reports
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNav('administration')}
                          className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl hover:bg-secondary dark:hover:bg-[#14243A] text-foreground flex items-center gap-2.5 cursor-pointer"
                        >
                          <Settings className="w-4 h-4 text-[#0878FF] dark:text-[#16B8FF]" /> Settings &amp; Administration
                        </button>
                        <div className="my-1 border-t border-border" />
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileOpen(false);
                            onLogout();
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl hover:bg-[#F04452]/10 text-[#F04452] flex items-center gap-2.5 cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" /> Sign Out
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <div className="flex-1 overflow-x-hidden overflow-y-auto custom-scrollbar">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8 py-3.5 sm:py-5 pb-24 lg:pb-8">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </div>
        </div>

        {/* Fixed 5-Tab Mobile Bottom Navigation Bar (Matching Pharmacy & BHW Reference) */}
        <nav
          aria-label="Mobile Bottom Navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 dark:bg-[#0D1B30]/95 backdrop-blur-xl border-t border-border shadow-[0_-8px_28px_rgba(0,0,0,0.3)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 max-w-md mx-auto px-1.5 items-center">
            {mobileBottomNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id && !isMoreOpen;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className="relative flex flex-col items-center justify-center h-full cursor-pointer select-none active:scale-95 transition-transform"
                >
                  {isActive ? (
                    <div
                      className="flex flex-col items-center justify-center px-3.5 py-1.5 rounded-2xl text-white transition-all border border-[#16B8FF]/75 shadow-[0_0_22px_rgba(8,120,255,0.45)] hover:brightness-105"
                      style={{
                        background: 'linear-gradient(135deg, #16B8FF 0%, #0878FF 100%)',
                        boxShadow: '0 4px 14px rgba(8, 120, 255, 0.38)',
                      }}
                    >
                      <Icon className="w-4.5 h-4.5 stroke-[2.2]" />
                      <span className="text-[10px] font-black leading-tight mt-0.5 tracking-tight">
                        {item.label}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-1 px-2 text-muted-foreground hover:text-foreground transition-colors">
                      <div className="relative">
                        <Icon className="w-5 h-5 stroke-[1.9]" />
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F04452] text-white text-[9px] font-black flex items-center justify-center border border-card">
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-bold leading-tight mt-1 tracking-tight">
                        {item.label}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}

            {/* More Tab */}
            <button
              type="button"
              onClick={() => setIsMoreOpen(!isMoreOpen)}
              className="relative flex flex-col items-center justify-center h-full cursor-pointer select-none active:scale-95 transition-transform"
            >
              {isMoreOpen || isMoreViewActive ? (
                <div
                  className="flex flex-col items-center justify-center px-3.5 py-1.5 rounded-2xl text-white transition-all border border-[#16B8FF]/75 shadow-[0_0_22px_rgba(8,120,255,0.45)] hover:brightness-105"
                  style={{
                    background: 'linear-gradient(135deg, #16B8FF 0%, #0878FF 100%)',
                    boxShadow: '0 4px 14px rgba(8, 120, 255, 0.38)',
                  }}
                >
                  <MoreHorizontal className="w-4.5 h-4.5 stroke-[2.2]" />
                  <span className="text-[10px] font-black leading-tight mt-0.5 tracking-tight">
                    More
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-1 px-2 text-muted-foreground hover:text-foreground transition-colors">
                  <MoreHorizontal className="w-5 h-5 stroke-[1.9]" />
                  <span className="text-[10px] font-bold leading-tight mt-1 tracking-tight">
                    More
                  </span>
                </div>
              )}
            </button>
          </div>
        </nav>

        {/* Mobile "More" Bottom Sheet Drawer */}
        <AnimatePresence>
          {isMoreOpen && (
            <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/60 backdrop-blur-xs"
                onClick={() => setIsMoreOpen(false)}
              />
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                className="relative z-50 bg-card dark:bg-[#14243A] border-t border-border rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
              >
                {/* Sheet Grab Handle & Header */}
                <div className="pt-3 pb-3 px-5 border-b border-border flex items-center justify-between shrink-0">
                  <div>
                    <div className="w-10 h-1 bg-muted-foreground/30 rounded-full mx-auto mb-2" />
                    <h3 className="text-sm sm:text-base font-black text-foreground">Warehouse Operations &amp; Master Data</h3>
                    <p className="text-[11px] text-muted-foreground">CHO Central Warehouse • Catbalogan City</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsMoreOpen(false)}
                    className="rounded-full h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>

                {/* Sheet Body */}
                <div className="p-4 overflow-y-auto custom-scrollbar space-y-5">
                  {/* Operations Section */}
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground px-1 mb-2">
                      Operations &amp; Accountability
                    </h4>
                    <div className="space-y-2">
                      {moreOperationsItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeView === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNav(item.id)}
                            className={cn(
                              'w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-all min-h-[54px] cursor-pointer',
                              isActive
                                ? 'bg-[#0878FF]/15 border-[#0878FF] text-[#0878FF] dark:text-[#16B8FF]'
                                : 'bg-secondary/50 dark:bg-[#0D1B30] hover:bg-secondary border-border text-foreground'
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-2">
                              <div
                                className={cn(
                                  'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                                  isActive
                                    ? 'bg-[#0878FF] text-white'
                                    : 'bg-[#E6F1FF] dark:bg-[#1B304C] text-[#0878FF] dark:text-[#16B8FF]'
                                )}
                              >
                                <Icon className="w-4.5 h-4.5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-black text-foreground truncate">{item.label}</p>
                                <p className="text-[11px] text-muted-foreground truncate">{item.desc}</p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Master Data Grid */}
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground px-1 mb-2">
                      Inventory Management &amp; Master Data
                    </h4>
                    <div className="grid grid-cols-2 gap-2.5">
                      {moreMasterDataItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeView === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNav(item.id)}
                            className={cn(
                              'flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all min-h-[48px] cursor-pointer',
                              isActive
                                ? 'bg-[#0878FF]/15 border-[#0878FF] text-[#0878FF] dark:text-[#16B8FF] font-black'
                                : 'bg-secondary/50 dark:bg-[#0D1B30] hover:bg-secondary border-border text-foreground font-bold'
                            )}
                          >
                            <Icon className="w-4 h-4 shrink-0 text-[#0878FF] dark:text-[#16B8FF]" />
                            <span className="text-xs leading-tight truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* User Profile & Theme / Sign Out */}
                  <div className="pt-2 border-t border-border flex flex-col gap-2.5">
                    <div className="flex items-center justify-between bg-secondary/50 dark:bg-[#0D1B30] p-3 rounded-xl border border-border">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreOpen(false);
                          setAccountModalTab('profile');
                          setAccountModalOpen(true);
                        }}
                        className="flex items-center gap-3 text-left hover:opacity-85 transition-opacity cursor-pointer group"
                      >
                        <UserAvatar
                          src={profilePhotoUrl}
                          name={userName}
                          portal="warehouse"
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-bold text-foreground group-hover:text-[#0878FF] dark:group-hover:text-[#16B8FF] transition-colors">{userName}</p>
                          <p className="text-[11px] text-muted-foreground">My Profile &amp; Security</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="flex items-center gap-1 bg-card border border-border rounded-full p-1 cursor-pointer"
                        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                      >
                        <div className={cn('p-1.5 rounded-full', theme === 'light' ? 'bg-[#0878FF] text-white' : 'text-muted-foreground')}>
                          <Sun className="w-3.5 h-3.5" />
                        </div>
                        <div className={cn('p-1.5 rounded-full', theme === 'dark' ? 'bg-[#0878FF] text-white' : 'text-muted-foreground')}>
                          <Moon className="w-3.5 h-3.5" />
                        </div>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#F04452]/10 hover:bg-[#F04452]/20 text-[#F04452] font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out of Warehouse Portal</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Warehouse Account Profile & Security Modal */}
        <AccountProfileModal
          isOpen={accountModalOpen}
          onClose={() => setAccountModalOpen(false)}
          portal="warehouse"
          initialTab={accountModalTab}
          onLogout={onLogout}
          onProfileUpdated={(updated) => {
            setUserName(updated.fullName);
            setUserEmail(updated.email || 'warehouse@emedics.gov.ph');
            setProfilePhotoUrl(updated.profilePhotoUrl || null);
          }}
        />
      </main>
    </div>
  );
}
