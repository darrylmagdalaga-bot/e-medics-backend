import React, { useState, useEffect } from 'react';
import {
  Settings, Building2, ShieldCheck, Sun, Moon, Check,
  Database, Layers, Tag, ClipboardCheck, BarChart3, Archive,
  MapPin, Lock, ChevronRight, LogOut, User, KeyRound, Shield
} from 'lucide-react';
import { Card } from '../../../../components/ui/card';
import { Button } from '../../../../components/ui/button';
import { cn } from '../../../../lib/utils';
import { UserAvatar, AccountProfileModal } from '../../../account';

interface WarehouseSettingsViewProps {
  onNavigate: (view: string) => void;
  onLogout: () => void;
}

export function WarehouseSettingsView({ onNavigate, onLogout }: WarehouseSettingsViewProps) {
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
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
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

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'dark';
  });

  const handleSetTheme = (nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme);
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(nextTheme);
    localStorage.setItem('warehouse_theme', nextTheme);
    localStorage.setItem('emedics-theme', nextTheme);
  };

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const masterDataLinks = [
    { id: 'medicines', label: 'Medicines Catalog', desc: 'Manage generic & brand formulations', icon: Database },
    { id: 'categories', label: 'Medicine Categories', desc: 'Therapeutic classifications', icon: Layers },
    { id: 'units', label: 'Medicine Units', desc: 'Packaging & dispensing units', icon: Tag },
    { id: 'suppliers', label: 'Suppliers Directory', desc: 'Accredited pharmaceutical vendors', icon: Building2 },
    { id: 'physical-count', label: 'Physical Inventory Count', desc: 'Count sessions & stock adjustments', icon: ClipboardCheck },
    { id: 'reports', label: 'Warehouse Reports', desc: 'Supply-chain & audit exports', icon: BarChart3 },
  ];

  return (
    <div className="space-y-4 sm:space-y-6 max-w-5xl font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-foreground tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#0878FF] dark:text-[#16B8FF]" />
            <span>Settings &amp; Administration</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            CHO Central Warehouse configuration, appearance preferences, FEFO policies, and master data administration.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onNavigate('inventory')}
          className="rounded-xl text-xs font-bold h-9 self-start sm:self-auto cursor-pointer"
        >
          <Archive className="w-3.5 h-3.5 mr-1.5 text-[#0878FF]" />
          Open Batch Inventory
        </Button>
      </div>

      {/* 0. My Profile & Account Security Card */}
      <Card className="p-4 sm:p-5 rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar
              src={profilePhotoUrl}
              name={userName}
              portal="warehouse"
              size="lg"
              indicator
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-foreground truncate">{userName}</h2>
                <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-[#E6F1FF] dark:bg-[#14243A] text-[#0878FF] dark:text-[#16B8FF] border border-[#0878FF]/30">
                  Warehouse
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Catbalogan CHO Central Warehouse</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAccountModalTab('profile');
                setIsAccountModalOpen(true);
              }}
              className="rounded-xl text-xs font-bold h-9 cursor-pointer border-[#0878FF]/30 text-[#0878FF] hover:bg-[#E6F1FF]/60 dark:hover:bg-[#14243A]"
            >
              <User className="w-3.5 h-3.5 mr-1.5" />
              My Profile
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAccountModalTab('security');
                setIsAccountModalOpen(true);
              }}
              className="rounded-xl text-xs font-bold h-9 cursor-pointer border-[#0878FF]/30 text-[#0878FF] hover:bg-[#E6F1FF]/60 dark:hover:bg-[#14243A]"
            >
              <KeyRound className="w-3.5 h-3.5 mr-1.5" />
              Change Password
            </Button>
          </div>
        </div>
      </Card>

      {/* 1. Facility Identity & RBAC Scope */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4 sm:p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E6F1FF] dark:bg-[#1B304C] border border-[#0878FF]/25 flex items-center justify-center text-[#0878FF] dark:text-[#16B8FF]">
                <Building2 className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-black text-foreground">Facility Identity</h2>
                <p className="text-[11px] text-muted-foreground">Primary Municipal Supply Hub</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#00C99A]/15 text-[#00C99A] border border-[#00C99A]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00C99A]" />
              Active
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-secondary/60 dark:bg-[#0D1B30] border border-border">
              <span className="text-[10px] font-bold uppercase text-muted-foreground block">Facility Name</span>
              <span className="font-black text-foreground mt-0.5 block">CHO Central Warehouse</span>
            </div>
            <div className="p-3 rounded-xl bg-secondary/60 dark:bg-[#0D1B30] border border-border">
              <span className="text-[10px] font-bold uppercase text-muted-foreground block">Jurisdiction</span>
              <span className="font-bold text-foreground mt-0.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF] shrink-0" />
                Catbalogan CHO
              </span>
            </div>
          </div>
        </Card>

        {/* FEFO & Transaction Safeguards */}
        <Card className="p-4 sm:p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00C99A]/15 border border-[#00C99A]/30 flex items-center justify-center text-[#00C99A]">
              <ShieldCheck className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-foreground">Supply-Chain &amp; FEFO Safeguards</h2>
              <p className="text-[11px] text-muted-foreground">Enforced server-side inventory integrity rules</p>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-xl bg-secondary/60 dark:bg-[#0D1B30] border border-border flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF]" />
                Expired Batch Allocation Lock
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#00C99A]/15 text-[#00C99A]">
                Strictly Blocked
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-secondary/60 dark:bg-[#0D1B30] border border-border flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0878FF] dark:text-[#16B8FF]" />
                FEFO Near-Expiry Alert Window
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#0878FF]/15 text-[#0878FF] dark:text-[#16B8FF]">
                90 Days
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* 2. Theme & Appearance */}
      <Card className="p-4 sm:p-5 rounded-2xl border border-border bg-card shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-black text-foreground">Warehouse Portal Appearance</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Switch between Midnight Navy + Electric Blue Dark Mode and Arctic Blue Light Mode.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => handleSetTheme('dark')}
            className={cn(
              'p-4 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 cursor-pointer',
              theme === 'dark'
                ? 'border-[#0878FF] bg-[#0878FF]/10 shadow-[0_0_20px_rgba(8,120,255,0.16)]'
                : 'border-border bg-secondary/40 hover:bg-secondary'
            )}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#061426] border border-[#233A57] flex items-center justify-center text-[#16B8FF] shrink-0">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black text-foreground">Dark Mode (Midnight Blue)</div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Deep navy surfaces (#061426 / #14243A) with electric blue (#0878FF) primary actions.
                </p>
              </div>
            </div>
            {theme === 'dark' && (
              <span className="w-6 h-6 rounded-full bg-[#0878FF] text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSetTheme('light')}
            className={cn(
              'p-4 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 cursor-pointer',
              theme === 'light'
                ? 'border-[#0878FF] bg-[#0878FF]/10 shadow-[0_0_20px_rgba(8,120,255,0.12)]'
                : 'border-border bg-secondary/40 hover:bg-secondary'
            )}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F4F7FB] border border-[#DCE5F0] flex items-center justify-center text-[#0878FF] shrink-0">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black text-foreground">Light Mode (Arctic Blue)</div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Clean white cards (#FFFFFF) on soft blue-gray canvas (#F4F7FB) with navy typography.
                </p>
              </div>
            </div>
            {theme === 'light' && (
              <span className="w-6 h-6 rounded-full bg-[#0878FF] text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>
        </div>
      </Card>

      {/* 3. Master Data & Administration Shortcuts */}
      <Card className="p-4 sm:p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3.5">
        <div>
          <h2 className="text-sm font-black text-foreground">Master Data &amp; Governance Modules</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Direct access to catalog management, physical inventory verification, and official reports.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {masterDataLinks.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="p-3.5 rounded-2xl border border-border bg-secondary/40 dark:bg-[#0D1B30]/80 hover:bg-secondary dark:hover:bg-[#1B304C] hover:border-[#0878FF]/45 flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#E6F1FF] dark:bg-[#1B304C] text-[#0878FF] dark:text-[#16B8FF] flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-foreground truncate">{item.label}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{item.desc}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-[#0878FF] group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            );
          })}
        </div>
      </Card>

      {/* Sign Out Card */}
      <Card className="p-4 rounded-2xl border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs sm:text-sm font-black text-foreground">Session &amp; Account Security</h3>
          <p className="text-[11px] text-muted-foreground">
            Signed in as Warehouse Admin (CHO Central Warehouse).
          </p>
        </div>
        <Button
          variant="destructive"
          size="sm"
          onClick={onLogout}
          className="rounded-xl text-xs font-bold h-9 cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5 mr-1.5" />
          Sign Out of Warehouse Portal
        </Button>
      </Card>

      {/* Warehouse Account Profile & Security Modal */}
      <AccountProfileModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        portal="warehouse"
        initialTab={accountModalTab}
        onLogout={onLogout}
        onProfileUpdated={(updated) => {
          setUserName(updated.fullName);
          setUserEmail(updated.email || 'warehouse@emedics.gov.ph');
          setProfilePhotoUrl(updated.profilePhotoUrl || null);
        }}
      />
    </div>
  );
}
