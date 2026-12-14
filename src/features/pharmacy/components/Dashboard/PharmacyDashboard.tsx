import React, { useEffect, useState, useCallback } from 'react';
import {
    Boxes,
    AlertTriangle,
    Clock,
    Truck,
    HeartHandshake,
    RefreshCw,
    ArrowRight,
    ShieldAlert,
    Send,
    History,
    Pill,
    CheckCircle2,
    ArrowUpRight,
    ArrowDownLeft,
    Calendar,
    MapPin,
    ShieldCheck,
    ChevronRight,
    FileText
} from 'lucide-react';
import { pharmacyApi } from '../../api';
import { PharmacyDashboardStats, StockMovementItem } from '../../types';
import { PharmacyTab } from '../Layout/PharmacyLayout';
import { CountUpNumber, SpotlightCard, TiltedHeroCard } from '../../../../components/ui/react-bits';
import { PharmacyBannerIllustration } from './PharmacyBannerIllustration';

interface PharmacyDashboardProps {
    onNavigate?: (tab: PharmacyTab) => void;
    onNavigateTab?: (tab: string) => void;
    onStatsLoaded?: (stats: PharmacyDashboardStats) => void;
}

export const PharmacyDashboard: React.FC<PharmacyDashboardProps> = ({
    onNavigate,
    onNavigateTab,
    onStatsLoaded
}) => {
    const navigateTo = useCallback((tab: PharmacyTab) => {
        if (onNavigate) onNavigate(tab);
        else if (onNavigateTab) onNavigateTab(tab);
    }, [onNavigate, onNavigateTab]);

    const [stats, setStats] = useState<PharmacyDashboardStats | null>(null);
    const [recentMovements, setRecentMovements] = useState<StockMovementItem[]>([]);
    const [pendingRxCount, setPendingRxCount] = useState<number>(0);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const currentDateFormatted = new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });

    const loadDashboardData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [statsData, movementsData, pendingRxs] = await Promise.all([
                pharmacyApi.getDashboardStats(),
                pharmacyApi.getStockMovements().catch(() => [] as StockMovementItem[]),
                pharmacyApi.getPrescriptionsQueue({ status: 'Pending' }).catch(() => [])
            ]);
            setStats(statsData);
            setRecentMovements(Array.isArray(movementsData) ? movementsData.slice(0, 5) : []);
            setPendingRxCount(Array.isArray(pendingRxs) ? pendingRxs.length : 0);
            if (onStatsLoaded) {
                onStatsLoaded(statsData);
            }
        } catch (err: any) {
            setError(err?.message || 'Unable to load Pharmacy dashboard metrics from server.');
        } finally {
            setLoading(false);
        }
    }, [onStatsLoaded]);

    useEffect(() => {
        loadDashboardData();
    }, [loadDashboardData]);

    if (loading && !stats) {
        return (
            <div className="space-y-4 sm:space-y-5 animate-pulse" aria-busy="true" aria-label="Loading Pharmacy Dashboard">
                <div className="h-36 sm:h-44 rounded-2xl bg-card border border-border p-5" />
                <div className="h-40 rounded-2xl bg-card border border-border p-4" />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="h-28 rounded-2xl bg-card border border-border p-4" />
                    ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="h-56 rounded-2xl bg-card border border-border" />
                    <div className="h-56 rounded-2xl bg-card border border-border" />
                </div>
            </div>
        );
    }

    if (error && !stats) {
        return (
            <div className="p-6 sm:p-8 rounded-2xl bg-card border border-rose-500/30 text-center max-w-xl mx-auto my-6 shadow-sm">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto mb-3 text-rose-500">
                    <ShieldAlert className="w-6 h-6" />
                </div>
                <h3 className="text-base font-black text-foreground">Unable to Load Pharmacy Dashboard</h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{error}</p>
                <button
                    onClick={loadDashboardData}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#009B63] hover:bg-[#008653] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Loading Dashboard</span>
                </button>
            </div>
        );
    }

    if (!stats) return null;

    const quickActions = [
        {
            id: 'qa-dispense',
            label: 'Dispense Medicine',
            desc: 'Patient dispensing',
            icon: Pill,
            primary: true,
            badge: pendingRxCount > 0 ? `${pendingRxCount} Rx` : undefined,
            onClick: () => navigateTo('dispense')
        },
        {
            id: 'qa-receive',
            label: 'Receive Stock',
            desc: 'Warehouse deliveries',
            icon: Truck,
            badge: stats.pendingDistributions > 0 ? `${stats.pendingDistributions}` : undefined,
            onClick: () => navigateTo('receive')
        },
        {
            id: 'qa-request',
            label: 'Request Stock',
            desc: 'From warehouse',
            icon: Send,
            badge: stats.pendingStockRequests > 0 ? `${stats.pendingStockRequests}` : undefined,
            onClick: () => navigateTo('requests')
        },
        {
            id: 'qa-inventory',
            label: 'View Inventory',
            desc: 'Batches & expiry',
            icon: Boxes,
            onClick: () => navigateTo('inventory')
        }
    ];

    const lowStockAlerts = stats.lowStockAlerts || [];
    const expiryAlerts = stats.expiryAlerts || [];
    const recentDispensing = stats.recentDispensing || [];
    const recentReceipts = stats.recentReceipts || [];
    return (
        <div className="space-y-3.5 sm:space-y-5 font-sans">
            {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300 font-semibold">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                    <button
                        onClick={loadDashboardData}
                        className="px-3 py-1 rounded-lg bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* ======================================================== */}
            {/* 1. HERO BANNER (Layered Emerald Wave & Glow Design)      */}
            {/* ======================================================== */}
            <TiltedHeroCard
                maxTilt={2.5}
                spotlightColor="rgba(0, 230, 154, 0.14)"
                className="rounded-2xl sm:rounded-3xl border border-[#C4E6D6] dark:border-[#1E463A] shadow-xs overflow-hidden bg-gradient-to-r from-[#E6F7EE] via-[#DDF5E9] to-[#C8EFE0] dark:from-[#051611] dark:via-[#07221A] dark:to-[#061C15]"
            >
                {/* Layered Organic Wave Shapes & Luminous Emerald Backlight (Matches Reference Image) */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                    {/* Intense Emerald Radial Backlight Behind Wave Crest */}
                    <div
                        className="absolute right-[12%] sm:right-[16%] top-[8%] w-56 h-56 sm:w-80 sm:h-80 rounded-full blur-2xl opacity-35 dark:opacity-90"
                        style={{
                            background: 'radial-gradient(circle, rgba(0, 224, 145, 0.55) 0%, rgba(0, 180, 115, 0.25) 45%, transparent 72%)'
                        }}
                    />

                    {/* Precision Dual-Layer Curved Hills SVG */}
                    <svg
                        viewBox="0 0 800 320"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full"
                        aria-hidden="true"
                    >
                        <defs>
                            {/* Wave 1 (Left/Middle Arching Hill) Fill */}
                            <linearGradient id="pharmacyWave1Dark" x1="0%" y1="0%" x2="15%" y2="100%">
                                <stop offset="0%" stopColor="#0E5E43" stopOpacity="0.95" />
                                <stop offset="100%" stopColor="#06281D" stopOpacity="0.98" />
                            </linearGradient>
                            <linearGradient id="pharmacyWave1Light" x1="0%" y1="0%" x2="15%" y2="100%">
                                <stop offset="0%" stopColor="#B8E9D4" stopOpacity="0.75" />
                                <stop offset="100%" stopColor="#9FDFC4" stopOpacity="0.9" />
                            </linearGradient>

                            {/* Wave 1 Glowing Rim Stroke */}
                            <linearGradient id="pharmacyWave1Rim" x1="0%" y1="100%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#00E69A" stopOpacity="0.15" />
                                <stop offset="50%" stopColor="#00E69A" stopOpacity="0.85" />
                                <stop offset="100%" stopColor="#00E69A" stopOpacity="0.2" />
                            </linearGradient>

                            {/* Wave 2 (Right Foreground Sweeping Curve) Fill */}
                            <linearGradient id="pharmacyWave2Dark" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#083326" stopOpacity="0.96" />
                                <stop offset="100%" stopColor="#041913" stopOpacity="0.99" />
                            </linearGradient>
                            <linearGradient id="pharmacyWave2Light" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#A6E3C9" stopOpacity="0.85" />
                                <stop offset="100%" stopColor="#8CD8B8" stopOpacity="0.95" />
                            </linearGradient>

                            {/* Wave 2 Subtle Rim Stroke */}
                            <linearGradient id="pharmacyWave2Rim" x1="0%" y1="100%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#00E69A" stopOpacity="0.05" />
                                <stop offset="55%" stopColor="#00E69A" stopOpacity="0.4" />
                                <stop offset="100%" stopColor="#00E69A" stopOpacity="0.15" />
                            </linearGradient>
                        </defs>

                        {/* Light Mode Waves */}
                        <g className="dark:hidden">
                            <path
                                d="M 390 320 Q 495 165 635 215 L 635 320 Z"
                                fill="url(#pharmacyWave1Light)"
                            />
                            <path
                                d="M 390 320 Q 495 165 635 215"
                                fill="none"
                                stroke="#009B63"
                                strokeOpacity="0.25"
                                strokeWidth="1.75"
                            />
                            <path
                                d="M 505 320 C 585 240, 665 110, 800 68 L 800 320 Z"
                                fill="url(#pharmacyWave2Light)"
                            />
                        </g>

                        {/* Dark Mode Waves (Exact Reference Match) */}
                        <g className="hidden dark:block">
                            {/* Back/Middle Dome Hill */}
                            <path
                                d="M 390 320 Q 495 165 635 215 L 635 320 Z"
                                fill="url(#pharmacyWave1Dark)"
                            />
                            {/* Luminous Emerald Rim on Back Hill */}
                            <path
                                d="M 390 320 Q 495 165 635 215"
                                fill="none"
                                stroke="url(#pharmacyWave1Rim)"
                                strokeWidth="2"
                            />
                            {/* Foreground Right Sweeping Curve */}
                            <path
                                d="M 505 320 C 585 240, 665 110, 800 68 L 800 320 Z"
                                fill="url(#pharmacyWave2Dark)"
                            />
                            {/* Subtle Rim on Foreground Curve */}
                            <path
                                d="M 505 320 C 585 240, 665 110, 800 68"
                                fill="none"
                                stroke="url(#pharmacyWave2Rim)"
                                strokeWidth="1.5"
                            />
                        </g>
                    </svg>
                </div>

                <div className="relative z-10 flex flex-row items-stretch justify-between">
                    {/* Left Column: Date Pill + Heading + Subtitle + Status Pills */}
                    <div className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 flex flex-col justify-center">
                        <div className="mb-2 sm:mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/85 dark:bg-[#082B20]/90 text-[#14231B] dark:text-[#F4FAF8] border border-[#009B63]/20 dark:border-[#00E69A]/25 shadow-2xs shrink-0">
                                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
                                <span>{currentDateFormatted}</span>
                            </span>
                        </div>

                        <h1 className="text-xl sm:text-2xl lg:text-[28px] font-black tracking-tight leading-tight text-[#14231B] dark:text-[#F4FAF8]">
                            Pharmacy Dashboard
                        </h1>
                        <p className="text-xs sm:text-sm mt-1 leading-snug max-w-lg text-[#4B6356] dark:text-[#B8CEC7]">
                            Manage medicine inventory, stock requests, receiving, and patient dispensing.
                        </p>

                        <div className="flex flex-wrap items-center gap-2 mt-3 sm:mt-3.5">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/80 dark:bg-[#093225]/90 text-[#14231B] dark:text-[#F4FAF8] border border-[#009B63]/20 dark:border-[#00E69A]/25">
                                <MapPin className="w-3.5 h-3.5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
                                <span>City Pharmacy</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-white/80 dark:bg-[#093225]/90 text-[#14231B] dark:text-[#F4FAF8] border border-[#009B63]/20 dark:border-[#00E69A]/25">
                                <ShieldCheck className="w-3.5 h-3.5 text-[#009B63] dark:text-[#00E69A] shrink-0" />
                                <span>Active</span>
                            </span>
                        </div>
                    </div>

                    {/* Right Column: Full-Height 3D Pharmacy Storefront Illustration */}
                    <div className="shrink-0 self-end flex items-end justify-end overflow-hidden pr-1 sm:pr-3 pt-2">
                        <PharmacyBannerIllustration className="w-40 min-[380px]:w-48 sm:w-64 md:w-76 lg:w-88 h-auto max-h-36 min-[380px]:max-h-40 sm:max-h-48 md:max-h-52 object-contain object-bottom transition-transform duration-300 hover:scale-[1.03]" />
                    </div>
                </div>
            </TiltedHeroCard>

            {/* ======================================================== */}
            {/* 2. QUICK ACTIONS SECTION (Section 4.C & Reference Image) */}
            {/* ======================================================== */}
            <section aria-label="Quick Actions" className="rounded-2xl sm:rounded-3xl border border-border bg-card p-3.5 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="text-sm sm:text-base font-black text-foreground tracking-tight">
                        Quick Actions
                    </h2>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={loadDashboardData}
                            disabled={loading}
                            className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            title="Refresh Dashboard"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#009B63]' : ''}`} />
                            <span className="hidden sm:inline">Refresh</span>
                        </button>
                        <button
                            onClick={() => navigateTo('history')}
                            className="inline-flex items-center gap-0.5 text-xs font-bold text-[#009B63] dark:text-[#00E69A] hover:underline cursor-pointer"
                        >
                            <span>View All</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                    {quickActions.map(action => {
                        const Icon = action.icon;
                        return (
                            <button
                                key={action.id}
                                onClick={action.onClick}
                                className={`group relative flex items-center justify-between gap-2.5 p-3 sm:p-3.5 rounded-2xl border text-left transition-all cursor-pointer min-h-[68px] ${
                                    action.primary
                                        ? 'bg-[#F2FBF6] dark:bg-[#0F3D33] border-[#009B63] dark:border-[#00C982] shadow-[0_0_20px_rgba(0,230,154,0.12)]'
                                        : 'bg-card hover:bg-secondary dark:hover:bg-[#193336] border-border hover:border-[#009B63]/40 dark:hover:border-[#00C982]/40'
                                }`}
                            >
                                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                    <div
                                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                                            action.primary
                                                ? 'bg-[#009B63] dark:bg-[#00C982] text-white shadow-xs'
                                                : 'bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A]'
                                        }`}
                                    >
                                        <Icon className="w-4.5 h-4.5" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs sm:text-[13px] font-black text-foreground leading-tight truncate">
                                                {action.label}
                                            </span>
                                            {action.badge && (
                                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-[#009B63] text-white shrink-0">
                                                    {action.badge}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                                            {action.desc}
                                        </p>
                                    </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-[#009B63] group-hover:translate-x-0.5 transition-all shrink-0" />
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* ======================================================== */}
            {/* 3. 4 COMPACT PHARMACY OVERVIEW KPI CARDS (Section 4.D)   */}
            {/* ======================================================== */}
            <section aria-label="Pharmacy Overview" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {/* 1. Total Medicines */}
                <SpotlightCard
                    onClick={() => navigateTo('inventory')}
                    spotlightColor="rgba(0, 155, 99, 0.16)"
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#009B63]/50 min-h-[104px]"
                >
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] flex items-center justify-center shrink-0 mt-0.5">
                            <Pill className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                            <span className="text-xs font-bold text-foreground block">
                                Total Medicines
                            </span>
                            <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                                <CountUpNumber value={stats.totalMedicines || 0} />
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                {(stats.totalCatalogMedicines || 0).toLocaleString()} in active catalog
                            </p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
                </SpotlightCard>

                {/* 2. Available Stock */}
                <SpotlightCard
                    onClick={() => navigateTo('inventory')}
                    spotlightColor="rgba(0, 155, 99, 0.16)"
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#009B63]/50 min-h-[104px]"
                >
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] flex items-center justify-center shrink-0 mt-0.5">
                            <Boxes className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                            <span className="text-xs font-bold text-foreground block">
                                Available Stock
                            </span>
                            <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                                <CountUpNumber value={stats.totalAvailableStock || 0} />
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                Across {stats.activeAvailableBatches || 0} non-expired batches
                            </p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
                </SpotlightCard>

                {/* 3. Low Stock */}
                <SpotlightCard
                    onClick={() => navigateTo('inventory')}
                    spotlightColor="rgba(245, 158, 11, 0.18)"
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#F59E0B]/50 min-h-[104px]"
                >
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-amber-500/15 text-[#F59E0B] flex items-center justify-center shrink-0 mt-0.5">
                            <AlertTriangle className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                            <span className="text-xs font-bold text-foreground block">
                                Low Stock
                            </span>
                            <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                                <CountUpNumber value={stats.lowStockCount || 0} />
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                At or below reorder level
                            </p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
                </SpotlightCard>

                {/* 4. Expiring Batches */}
                <SpotlightCard
                    onClick={() => navigateTo('inventory')}
                    spotlightColor="rgba(39, 133, 232, 0.18)"
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-2 hover:border-[#3B82F6]/50 min-h-[104px]"
                >
                    <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                        <div
                            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                stats.expiredBatches > 0
                                    ? 'bg-rose-500/15 text-[#EF4444]'
                                    : 'bg-[#3B82F6]/12 text-[#3B82F6]'
                            }`}
                        >
                            <Clock className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                            <span className="text-xs font-bold text-foreground block">
                                Expiring Batches
                            </span>
                            <div className="text-xl sm:text-2xl font-black text-foreground tracking-tight mt-0.5">
                                <CountUpNumber value={(stats.nearExpiryBatches || 0) + (stats.expiredBatches || 0)} />
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                {stats.expiredBatches > 0
                                    ? `${stats.expiredBatches} expired (${stats.totalExpiredUnits} blocked)`
                                    : 'Within 90-day FEFO window'}
                            </p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 self-start mt-1" />
                </SpotlightCard>
            </section>
            {/* ======================================================== */}
            {/* 4 & 5. INVENTORY ALERTS & RECENT ACTIVITY (Side-by-Side) */}
            {/* ======================================================== */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-5">
                {/* SECTION 4: INVENTORY ALERTS & FEFO PRIORITY (Section 4.E) */}
                <section aria-label="Inventory Alerts" className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-start justify-between gap-2.5 mb-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-amber-500/15 text-[#F59E0B] flex items-center justify-center shrink-0 mt-0.5">
                                    <AlertTriangle className="w-4.5 h-4.5" />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                                        Inventory Alerts & FEFO Priority
                                    </h2>
                                    <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                                        Expired stock (blocked), near-expiry batches, and low-stock medicines.
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => navigateTo('inventory')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#009B63]/30 bg-[#F2FBF6] dark:bg-[#193336] text-[#009B63] dark:text-[#00E69A] text-xs font-bold hover:bg-[#DDF5E9] transition-colors shrink-0 cursor-pointer"
                            >
                                <span>View Inventory</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                        </div>

                        {/* Compact Summary Row */}
                        <div className="grid grid-cols-3 gap-2 mb-3.5">
                            <div
                                className={`px-3 py-2 rounded-xl border text-center ${
                                    stats.expiredBatches > 0
                                        ? 'bg-rose-500/10 border-rose-500/30 text-[#EF4444]'
                                        : 'bg-secondary/60 border-border text-muted-foreground'
                                }`}
                            >
                                <div className="text-[10px] font-bold uppercase tracking-wider">Expired</div>
                                <div className="text-sm sm:text-base font-black text-foreground mt-0.5">
                                    {stats.expiredBatches || 0}
                                </div>
                            </div>
                            <div
                                className={`px-3 py-2 rounded-xl border text-center ${
                                    stats.nearExpiryBatches > 0
                                        ? 'bg-amber-500/10 border-amber-500/30 text-[#F59E0B]'
                                        : 'bg-secondary/60 border-border text-muted-foreground'
                                }`}
                            >
                                <div className="text-[10px] font-bold uppercase tracking-wider">Near Expiry</div>
                                <div className="text-sm sm:text-base font-black text-foreground mt-0.5">
                                    {stats.nearExpiryBatches || 0}
                                </div>
                            </div>
                            <div
                                className={`px-3 py-2 rounded-xl border text-center ${
                                    stats.lowStockCount > 0
                                        ? 'bg-[#3B82F6]/10 border-[#3B82F6]/25 text-[#3B82F6]'
                                        : 'bg-secondary/60 border-border text-muted-foreground'
                                }`}
                            >
                                <div className="text-[10px] font-bold uppercase tracking-wider">Low Stock</div>
                                <div className="text-sm sm:text-base font-black text-foreground mt-0.5">
                                    {stats.lowStockCount || 0}
                                </div>
                            </div>
                        </div>

                        {/* Priority Alert List (Matches Reference Image Rows) */}
                        {expiryAlerts.length === 0 && lowStockAlerts.length === 0 ? (
                            <div className="py-6 px-4 rounded-2xl bg-secondary/40 border border-border text-center">
                                <CheckCircle2 className="w-7 h-7 text-[#009B63] dark:text-[#00E69A] mx-auto mb-1.5" />
                                <p className="text-xs font-bold text-foreground">All Batches Healthy & Stocked</p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                    Zero expired batches, near-expiry warnings, or low-stock medicines.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {expiryAlerts.slice(0, 3).map(alert => (
                                    <button
                                        key={`exp-${alert.StockID}`}
                                        onClick={() => navigateTo('inventory')}
                                        className="w-full p-3 rounded-2xl bg-secondary/40 hover:bg-secondary/80 border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className={`px-2.5 py-1 text-[10px] font-black rounded-full uppercase shrink-0 ${
                                                    alert.AlertStatus === 'Expired'
                                                        ? 'bg-rose-500/15 text-[#EF4444] border border-rose-500/30'
                                                        : 'bg-amber-500/15 text-[#F59E0B] border border-amber-500/30'
                                                }`}
                                            >
                                                {alert.AlertStatus === 'Expired' ? 'EXPIRED' : `${alert.DaysToExpiry}D LEFT`}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-xs sm:text-sm font-black text-foreground truncate">
                                                    {alert.ProductName}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground truncate">
                                                    Batch {alert.LotNumber} • {alert.AlertStatus === 'Expired' ? 'Blocked from dispensing' : 'FEFO priority'}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <span className="text-xs font-black text-foreground">
                                                {alert.Quantity.toLocaleString()} units
                                            </span>
                                            <ChevronRight className="w-4 h-4 text-muted-foreground" />
                                        </div>
                                    </button>
                                ))}

                                {lowStockAlerts.slice(0, 3).map(alert => (
                                    <button
                                        key={`low-${alert.MedicineID}`}
                                        onClick={() => navigateTo('inventory')}
                                        className="w-full p-3 rounded-2xl bg-secondary/40 hover:bg-secondary/80 border border-border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className="px-2.5 py-1 text-[10px] font-black rounded-full uppercase bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 shrink-0">
                                                LOW STOCK
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-xs sm:text-sm font-black text-foreground truncate">
                                                    {alert.ProductName}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground truncate">
                                                    {alert.BatchCount} active batch(es)
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <span className="text-xs font-black text-[#009B63] dark:text-[#00E69A]">
                                                {alert.TotalAvailableStock.toLocaleString()} left
                                            </span>
                                            <ChevronRight className="w-4 h-4 text-muted-foreground" />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                {/* SECTION 5: RECENT ACTIVITY (Section 4.F) */}
                <section aria-label="Recent Activity" className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-full bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] flex items-center justify-center shrink-0">
                                    <History className="w-4.5 h-4.5" />
                                </div>
                                <div>
                                    <h2 className="text-sm sm:text-base font-black text-foreground leading-tight">
                                        Recent Activity
                                    </h2>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Latest dispensing, stock receipts, and batch movements
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => navigateTo('movements')}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#009B63] dark:text-[#00E69A] hover:underline shrink-0 cursor-pointer"
                            >
                                <span>View All</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>

                        {recentMovements.length === 0 && recentDispensing.length === 0 && recentReceipts.length === 0 ? (
                            <div className="py-8 px-4 rounded-2xl bg-secondary/40 border border-border text-center">
                                <FileText className="w-7 h-7 text-muted-foreground mx-auto mb-1.5 opacity-60" />
                                <p className="text-xs font-bold text-foreground">No Recent Transactions</p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                    Dispensed medicines and verified Warehouse receipts will appear here.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {recentMovements.length > 0
                                    ? recentMovements.slice(0, 4).map(mov => {
                                          const isReceipt = mov.TransactionType === 'RECEIPT' || mov.TransactionType === 'REVERSAL';
                                          return (
                                              <button
                                                  key={mov.TransactionID}
                                                  onClick={() => navigateTo(mov.TransactionType === 'DISPENSE' ? 'history' : 'movements')}
                                                  className="w-full p-3 rounded-2xl bg-secondary/40 hover:bg-secondary/80 border border-border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                                              >
                                                  <div className="flex items-center gap-2.5 min-w-0">
                                                      <div
                                                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                                              isReceipt
                                                                  ? 'bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A]'
                                                                  : 'bg-[#3B82F6]/12 text-[#3B82F6]'
                                                          }`}
                                                      >
                                                          {isReceipt ? (
                                                              <ArrowDownLeft className="w-4 h-4" />
                                                          ) : (
                                                              <ArrowUpRight className="w-4 h-4" />
                                                          )}
                                                      </div>
                                                      <div className="min-w-0">
                                                          <div className="text-xs font-bold text-foreground truncate">
                                                              {mov.ProductName}
                                                          </div>
                                                          <div className="text-[11px] text-muted-foreground truncate">
                                                              {mov.TransactionType} • {mov.ReferenceNumber}
                                                          </div>
                                                      </div>
                                                  </div>
                                                  <div className="text-right shrink-0">
                                                      <div
                                                          className={`text-xs font-black ${
                                                              isReceipt ? 'text-[#009B63] dark:text-[#00E69A]' : 'text-foreground'
                                                          }`}
                                                      >
                                                          {isReceipt ? '+' : '-'}{Math.abs(mov.Quantity).toLocaleString()}
                                                      </div>
                                                      <div className="text-[10px] text-muted-foreground">
                                                          {new Date(mov.CreatedDate).toLocaleDateString()}
                                                      </div>
                                                  </div>
                                              </button>
                                          );
                                      })
                                    : recentDispensing.slice(0, 4).map(rec => (
                                          <button
                                              key={rec.SaleID}
                                              onClick={() => navigateTo('history')}
                                              className="w-full p-3 rounded-2xl bg-secondary/40 hover:bg-secondary/80 border border-border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                                          >
                                              <div className="flex items-center gap-2.5 min-w-0">
                                                  <div className="w-8 h-8 rounded-full bg-[#DDF5E9] dark:bg-[#0F3D33] text-[#009B63] dark:text-[#00E69A] flex items-center justify-center shrink-0">
                                                      <HeartHandshake className="w-4 h-4" />
                                                  </div>
                                                  <div className="min-w-0">
                                                      <div className="text-xs font-bold text-foreground truncate">
                                                          {rec.PatientName}
                                                      </div>
                                                      <div className="text-[11px] text-muted-foreground truncate">
                                                          {rec.DispenseNumber}
                                                      </div>
                                                  </div>
                                              </div>
                                              <div className="text-right shrink-0">
                                                  <div className="text-xs font-black text-[#009B63] dark:text-[#00E69A]">
                                                      {rec.TotalUnits} units
                                                  </div>
                                                  <div className="text-[10px] text-muted-foreground">
                                                      {new Date(rec.SaleDate).toLocaleDateString()}
                                                  </div>
                                              </div>
                                          </button>
                                      ))}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
};