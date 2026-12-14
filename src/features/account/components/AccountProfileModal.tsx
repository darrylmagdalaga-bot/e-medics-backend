import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  User,
  Shield,
  Camera,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Building2,
  Calendar,
  IdCard,
  Lock,
  Save,
  Check,
  AlertTriangle,
  LogOut,
  RefreshCw,
  Mail,
  Phone,
  ShieldCheck,
  KeyRound,
  MapPin,
  Sparkles,
  Info
} from 'lucide-react';
import { UserProfile, ProfileUpdatePayload, PasswordChangePayload } from '../types';
import { accountApi } from '../api';
import { UserAvatar } from './UserAvatar';

interface AccountProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  portal: 'warehouse' | 'pharmacy';
  initialTab?: 'profile' | 'security';
  onLogout?: () => void;
  onProfileUpdated?: (updated: UserProfile) => void;
}

export const AccountProfileModal: React.FC<AccountProfileModalProps> = ({
  isOpen,
  onClose,
  portal,
  initialTab = 'profile',
  onLogout,
  onProfileUpdated
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>(initialTab);

  // Initialize profile with cached local session values so UI is never empty
  const getInitialFallbackProfile = (): UserProfile => {
    if (typeof window === 'undefined') {
      return {
        userId: 1,
        username: 'user',
        fullName: 'User',
        email: '',
        contactNumber: '',
        profilePhotoUrl: null,
        role: portal === 'warehouse' ? 'Warehouse Admin' : 'City Pharmacist',
        department: portal === 'warehouse' ? 'Warehouse & Supply Division' : 'Pharmacy Division',
        locationId: 1,
        locationName: portal === 'warehouse' ? 'CHO Central Warehouse' : 'City Pharmacy',
        isActive: true,
        dateCreated: new Date().toISOString()
      };
    }
    const rawId = sessionStorage.getItem('pharma_userId') || localStorage.getItem('pharma_userId') || '1';
    const parsedId = parseInt(rawId, 10) || 1;
    const name = localStorage.getItem('pharma_fullName') || localStorage.getItem('pharma_userName') || 'User';
    const username = localStorage.getItem('pharma_userName') || localStorage.getItem('username') || 'user';
    const email = localStorage.getItem('pharma_userEmail') || '';
    const photo = localStorage.getItem('pharma_profilePhotoUrl') || null;
    const role = localStorage.getItem('pharma_role') || (portal === 'warehouse' ? 'Warehouse Admin' : 'City Pharmacist');

    return {
      userId: parsedId,
      username,
      fullName: name,
      email,
      contactNumber: '',
      profilePhotoUrl: photo,
      role: role.charAt(0).toUpperCase() + role.slice(1),
      department: portal === 'warehouse' ? 'Warehouse & Supply Division' : 'Pharmacy Division',
      locationId: 1,
      locationName: portal === 'warehouse' ? 'CHO Central Warehouse' : 'City Pharmacy',
      isActive: true,
      dateCreated: new Date().toISOString()
    };
  };

  const [profile, setProfile] = useState<UserProfile>(getInitialFallbackProfile);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);

  // Profile Edit Form State
  const [fullName, setFullName] = useState(() => profile.fullName || '');
  const [email, setEmail] = useState(() => profile.email || '');
  const [contactNumber, setContactNumber] = useState(() => profile.contactNumber || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);
  const [profileErrorMsg, setProfileErrorMsg] = useState<string | null>(null);

  // Photo State
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoErrorMsg, setPhotoErrorMsg] = useState<string | null>(null);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccessMsg, setPasswordSuccessMsg] = useState<string | null>(null);
  const [passwordErrorMsg, setPasswordErrorMsg] = useState<string | null>(null);

  // Portal Theme constants
  const isWarehouse = portal === 'warehouse';
  const themeAccentColor = isWarehouse ? '#0878FF' : '#009B63';
  const themeAccentSecondary = isWarehouse ? '#16B8FF' : '#00E69A';

  const portalBadge = isWarehouse ? 'CHO CENTRAL WAREHOUSE' : 'CITY PHARMACY PORTAL';
  const portalGlow = isWarehouse
    ? 'shadow-[0_0_28px_rgba(8,120,255,0.20)]'
    : 'shadow-[0_0_28px_rgba(0,155,99,0.20)]';

  // Synchronize initial tab and fetch fresh profile when modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      // Pre-seed from cache
      const cached = getInitialFallbackProfile();
      setProfile(cached);
      setFullName(cached.fullName || '');
      setEmail(cached.email || '');
      setContactNumber(cached.contactNumber || '');

      setProfileSuccessMsg(null);
      setProfileErrorMsg(null);
      setPasswordSuccessMsg(null);
      setPasswordErrorMsg(null);
      setPhotoErrorMsg(null);
      setConfirmRemovePhoto(false);
      setFetchWarning(null);
      resetPasswordForm();

      loadProfile();
    }
  }, [isOpen, initialTab]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const loadProfile = async () => {
    setIsLoadingProfile(true);
    setFetchWarning(null);
    try {
      const data = await accountApi.getProfile();
      if (data && data.userId) {
        setProfile(data);
        setFullName(data.fullName || '');
        setEmail(data.email || '');
        setContactNumber(data.contactNumber || '');

        // Sync local cache
        if (data.fullName) localStorage.setItem('pharma_fullName', data.fullName);
        if (data.email) localStorage.setItem('pharma_userEmail', data.email);
        if (data.profilePhotoUrl) {
          localStorage.setItem('pharma_profilePhotoUrl', data.profilePhotoUrl);
        } else {
          localStorage.removeItem('pharma_profilePhotoUrl');
        }
      }
    } catch (err: any) {
      // Don't show harsh full-screen red error if cached data is already active
      setFetchWarning(err.message || 'Offline mode: displaying cached profile information.');
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const resetPasswordForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  // Profile Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSuccessMsg(null);
    setProfileErrorMsg(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedContact = contactNumber.trim();

    if (!trimmedName) {
      setProfileErrorMsg('Full Name is required.');
      return;
    }

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setProfileErrorMsg('Please provide a valid email address.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const payload: ProfileUpdatePayload = {
        fullName: trimmedName,
        email: trimmedEmail,
        contactNumber: trimmedContact
      };
      const res = await accountApi.updateProfile(payload);
      const updatedProfile = res.profile || {
        ...profile,
        fullName: trimmedName,
        email: trimmedEmail,
        contactNumber: trimmedContact
      };

      setProfile(updatedProfile);
      setFullName(updatedProfile.fullName || '');
      setEmail(updatedProfile.email || '');
      setContactNumber(updatedProfile.contactNumber || '');

      // Sync with localStorage
      localStorage.setItem('pharma_fullName', updatedProfile.fullName);
      if (updatedProfile.email) localStorage.setItem('pharma_userEmail', updatedProfile.email);

      // Notify parent layout and broadcast event
      onProfileUpdated?.(updatedProfile);
      window.dispatchEvent(new CustomEvent('emedics-profile-updated', { detail: updatedProfile }));

      setProfileSuccessMsg('Your profile has been updated successfully.');
      setTimeout(() => setProfileSuccessMsg(null), 4000);
    } catch (err: any) {
      setProfileErrorMsg(err.message || 'Unable to update your profile. Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Photo Upload
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoErrorMsg(null);

    // Validate size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setPhotoErrorMsg('Image size exceeds 5MB limit. Please choose a smaller photo.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Validate type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setPhotoErrorMsg('Only JPG, PNG, and WebP images are supported.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      setIsUploadingPhoto(true);
      try {
        const res = await accountApi.uploadPhoto(base64);
        const photoUrl = res.profilePhotoUrl || base64;
        const updated = { ...profile, profilePhotoUrl: photoUrl };
        setProfile(updated);
        localStorage.setItem('pharma_profilePhotoUrl', photoUrl);
        onProfileUpdated?.(updated);
        window.dispatchEvent(new CustomEvent('emedics-profile-updated', { detail: updated }));
        setProfileSuccessMsg('Profile photo updated successfully.');
        setTimeout(() => setProfileSuccessMsg(null), 4000);
      } catch (err: any) {
        setPhotoErrorMsg(err.message || 'Unable to upload profile photo.');
      } finally {
        setIsUploadingPhoto(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setPhotoErrorMsg('Failed to read image file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  // Photo Remove
  const handleRemovePhoto = async () => {
    setIsUploadingPhoto(true);
    setPhotoErrorMsg(null);
    try {
      await accountApi.removePhoto();
      const updated = { ...profile, profilePhotoUrl: null };
      setProfile(updated);
      localStorage.removeItem('pharma_profilePhotoUrl');
      onProfileUpdated?.(updated);
      window.dispatchEvent(new CustomEvent('emedics-profile-updated', { detail: updated }));
      setProfileSuccessMsg('Profile photo removed successfully.');
      setTimeout(() => setProfileSuccessMsg(null), 4000);
      setConfirmRemovePhoto(false);
    } catch (err: any) {
      setPhotoErrorMsg(err.message || 'Unable to remove profile photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Password Validation
  const hasMinLength = newPassword.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const isMatch = newPassword !== '' && newPassword === confirmPassword;
  const isDifferentFromCurrent = newPassword !== '' && newPassword !== currentPassword;
  const isPasswordValid = hasMinLength && hasLetter && hasNumber && isMatch && isDifferentFromCurrent;

  // Strength score (0-4)
  const calculateStrength = () => {
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (/[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword)) score++;
    if (/[0-9]/.test(newPassword)) score++;
    if (/[^a-zA-Z0-9]/.test(newPassword)) score++;
    return score;
  };
  const strengthScore = calculateStrength();
  const strengthLabels = ['Too Weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['bg-rose-500', 'bg-orange-500', 'bg-amber-500', 'bg-blue-500', 'bg-emerald-500'];

  // Handle Password Submit
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSuccessMsg(null);
    setPasswordErrorMsg(null);

    if (!currentPassword) {
      setPasswordErrorMsg('Current password is required.');
      return;
    }
    if (!isPasswordValid) {
      setPasswordErrorMsg('Please satisfy all password security requirements.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const payload: PasswordChangePayload = {
        currentPassword,
        newPassword,
        confirmPassword
      };
      await accountApi.changePassword(payload);
      setPasswordSuccessMsg('Your password has been changed successfully.');
      resetPasswordForm();
      loadProfile();
    } catch (err: any) {
      setPasswordErrorMsg(err.message || 'Unable to change password. Please check your current password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 overflow-hidden">
      {/* Aesthetic Frosted Glass Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-md transition-opacity duration-300 animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Main Responsive Dialog / Mobile Bottom Sheet */}
      <div
        className={`relative w-full sm:max-w-2xl bg-card border border-border/80 rounded-t-[32px] sm:rounded-3xl ${portalGlow} shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[88vh] overflow-hidden transition-all duration-300 animate-in slide-in-from-bottom-6 sm:zoom-in-95`}
      >
        {/* Mobile Tactile Pull Handle */}
        <div className="w-full pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Header with Frosted Effect and Portal Gradient Glow */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-border/70 flex items-center justify-between gap-3 bg-secondary/35 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md transition-transform hover:scale-105"
              style={{
                background: `linear-gradient(135deg, ${themeAccentSecondary} 0%, ${themeAccentColor} 100%)`
              }}
            >
              <User className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-foreground tracking-tight truncate">
                  My Account
                </h2>
                <span
                  className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0"
                  style={{
                    backgroundColor: isWarehouse ? 'rgba(8,120,255,0.12)' : 'rgba(0,155,99,0.12)',
                    borderColor: isWarehouse ? 'rgba(8,120,255,0.30)' : 'rgba(0,155,99,0.30)',
                    color: themeAccentColor
                  }}
                >
                  {portalBadge}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-muted-foreground truncate mt-0.5">
                Personal credentials, avatar &amp; security settings
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-secondary hover:bg-secondary/80 border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all cursor-pointer shrink-0 active:scale-90"
            aria-label="Close Account Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modern iOS/Linear Segmented Pill Tab Bar */}
        <div className="px-5 sm:px-6 py-2.5 bg-card border-b border-border/60 shrink-0">
          <div className="bg-secondary/70 dark:bg-secondary/40 p-1 rounded-2xl flex gap-1 border border-border/50">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer select-none ${
                activeTab === 'profile'
                  ? 'bg-card dark:bg-[#14243A] text-foreground shadow-xs border border-border/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
              }`}
            >
              <User
                className="w-4 h-4 transition-colors"
                style={{ color: activeTab === 'profile' ? themeAccentColor : undefined }}
              />
              <span>My Profile</span>
              {activeTab === 'profile' && (
                <span
                  className="w-1.5 h-1.5 rounded-full ml-0.5"
                  style={{ backgroundColor: themeAccentColor }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer select-none ${
                activeTab === 'security'
                  ? 'bg-card dark:bg-[#14243A] text-foreground shadow-xs border border-border/60'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
              }`}
            >
              <ShieldCheck
                className="w-4 h-4 transition-colors"
                style={{ color: activeTab === 'security' ? themeAccentColor : undefined }}
              />
              <span>Account Security</span>
              {activeTab === 'security' && (
                <span
                  className="w-1.5 h-1.5 rounded-full ml-0.5"
                  style={{ backgroundColor: themeAccentColor }}
                />
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Content Body with Smooth Mobile Inertia */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6 custom-scrollbar pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* Subtle Cache Notice (Non-Intrusive, never an ugly full red error) */}
          {fetchWarning && (
            <div className="p-2.5 px-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300 font-medium">
              <div className="flex items-center gap-2 truncate">
                <Info className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                <span className="truncate">{fetchWarning}</span>
              </div>
              <button
                type="button"
                onClick={loadProfile}
                disabled={isLoadingProfile}
                className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isLoadingProfile ? 'animate-spin' : ''}`} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* TAB 1: MY PROFILE */}
          {activeTab === 'profile' && (
            <div className="space-y-5 sm:space-y-6">
              {/* Profile Save Feedback Notification */}
              {profileSuccessMsg && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300 font-bold animate-in fade-in shadow-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>{profileSuccessMsg}</span>
                </div>
              )}

              {profileErrorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300 font-bold animate-in fade-in shadow-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{profileErrorMsg}</span>
                </div>
              )}

              {/* 1. Hero Profile Photo Card with Ambient Tint */}
              <div
                className="p-4 sm:p-5 rounded-3xl border border-border/80 bg-gradient-to-br from-secondary/40 via-secondary/20 to-card relative overflow-hidden shadow-xs"
              >
                <div className="flex items-center justify-between mb-3.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" style={{ color: themeAccentColor }} />
                    <span>Profile Photo &amp; Avatar</span>
                  </span>
                  {profile.profilePhotoUrl ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                      Custom Photo
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                      Default Initials
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                  {/* Avatar Frame with Status Ring and Quick-Camera Action */}
                  <div className="relative group shrink-0">
                    <div className="p-1 rounded-full bg-background border border-border shadow-md">
                      <UserAvatar
                        src={profile.profilePhotoUrl}
                        name={fullName || profile.fullName || 'User'}
                        portal={portal}
                        size="2xl"
                        indicator
                      />
                    </div>

                    {/* Quick Camera Overlay Pill */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingPhoto}
                      title="Upload New Photo"
                      aria-label="Upload New Photo"
                      className="absolute bottom-0 right-0 w-8 h-8 rounded-full text-white shadow-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-110 active:scale-95 disabled:opacity-50"
                      style={{
                        background: `linear-gradient(135deg, ${themeAccentSecondary} 0%, ${themeAccentColor} 100%)`
                      }}
                    >
                      <Camera className="w-4 h-4" />
                    </button>

                    {isUploadingPhoto && (
                      <div className="absolute inset-0 rounded-full bg-black/60 backdrop-blur-xs flex items-center justify-center text-white">
                        <RefreshCw className="w-7 h-7 animate-spin" />
                      </div>
                    )}
                  </div>

                  {/* Actions & Specs */}
                  <div className="flex-1 space-y-2.5 text-center sm:text-left min-w-0">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">
                        {fullName || profile.fullName}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Supports high-resolution JPG, PNG, or WebP. Max file size: 5 MB.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handlePhotoSelect}
                        disabled={isUploadingPhoto}
                      />

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingPhoto}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-xs flex items-center gap-2 cursor-pointer transition-all hover:opacity-95 active:scale-95 disabled:opacity-50"
                        style={{
                          background: `linear-gradient(135deg, ${themeAccentSecondary} 0%, ${themeAccentColor} 100%)`
                        }}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{profile.profilePhotoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                      </button>

                      {profile.profilePhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemovePhoto(true)}
                          disabled={isUploadingPhoto}
                          className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    {photoErrorMsg && (
                      <p className="text-xs text-rose-500 font-bold flex items-center gap-1 mt-1 justify-center sm:justify-start animate-in fade-in">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {photoErrorMsg}
                      </p>
                    )}
                  </div>
                </div>

                {/* Confirm Remove Dialog */}
                {confirmRemovePhoto && (
                  <div className="mt-3.5 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row items-center justify-between gap-2.5 animate-in fade-in">
                    <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 font-bold">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                      <span>Remove current photo and restore default initials avatar?</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmRemovePhoto(false)}
                        className="px-3 py-1.5 text-xs font-bold rounded-xl bg-secondary text-foreground hover:bg-secondary/80 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        disabled={isUploadingPhoto}
                        className="px-3 py-1.5 text-xs font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        Yes, Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Personal Information Edit Form */}
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" style={{ color: themeAccentColor }} />
                    <span>Personal Profile Details</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground italic">
                    * Required field
                  </span>
                </div>

                <div className="space-y-3.5">
                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-foreground flex items-center justify-between">
                      <span>Full Name <span className="text-rose-500">*</span></span>
                    </label>
                    <div className="relative rounded-2xl border border-border/80 bg-card focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={fullName}
                        onChange={e => setFullName(e.target.value)}
                        placeholder="e.g. Maria Santos"
                        required
                        className="w-full pl-10 pr-3.5 py-3 text-base sm:text-sm font-bold bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Email */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-foreground">
                        Email Address
                      </label>
                      <div className="relative rounded-2xl border border-border/80 bg-card focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all">
                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          type="email"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          placeholder="user@emedics.gov.ph"
                          className="w-full pl-10 pr-3.5 py-3 text-base sm:text-sm font-bold bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Contact Number */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-foreground">
                        Contact Number
                      </label>
                      <div className="relative rounded-2xl border border-border/80 bg-card focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all">
                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                          <Phone className="w-4 h-4" />
                        </div>
                        <input
                          type="tel"
                          value={contactNumber}
                          onChange={e => setContactNumber(e.target.value)}
                          placeholder="0912-345-6789"
                          className="w-full pl-10 pr-3.5 py-3 text-base sm:text-sm font-bold bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="w-full sm:w-auto px-6 py-3 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all hover:opacity-95 active:scale-95 disabled:opacity-50"
                    style={{
                      background: `linear-gradient(135deg, ${themeAccentSecondary} 0%, ${themeAccentColor} 100%)`
                    }}
                  >
                    {isSavingProfile ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* 3. Non-Editable System Details (Bento Grid) */}
              <div className="p-4 sm:p-5 rounded-3xl border border-border/70 bg-secondary/25 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <IdCard className="w-3.5 h-3.5" style={{ color: themeAccentColor }} />
                    <span>System Account Information</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Verified Active
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">User ID</span>
                    <span className="font-mono font-black text-foreground mt-0.5 block truncate">
                      #{profile.userId || '1'}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Username</span>
                    <span className="font-bold text-foreground mt-0.5 block truncate">
                      @{profile.username || 'user'}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Role &amp; Permissions</span>
                    <span className="font-bold text-foreground mt-0.5 block truncate">
                      {profile.role || 'Staff'}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Department</span>
                    <span className="font-bold text-foreground mt-0.5 block truncate">
                      {profile.department || 'City Health Office'}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Assigned Facility</span>
                    <span className="font-bold text-foreground mt-0.5 block truncate">
                      {profile.locationName || 'Catbalogan CHO'}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">Member Since</span>
                    <span className="font-bold text-foreground mt-0.5 block truncate">
                      {profile.dateCreated ? new Date(profile.dateCreated).toLocaleDateString() : 'Active Member'}
                    </span>
                  </div>
                </div>

                <div className="p-2.5 rounded-2xl bg-secondary/50 border border-border/50 text-[11px] text-muted-foreground flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  <span>
                    System roles, facility allocation, and system scopes are strictly enforced and can only be altered by authorized CHO Administrators.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACCOUNT SECURITY */}
          {activeTab === 'security' && (
            <div className="space-y-5 sm:space-y-6">
              {/* Feedback messages */}
              {passwordSuccessMsg && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-300 font-bold animate-in fade-in shadow-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                    <span className="truncate">{passwordSuccessMsg}</span>
                  </div>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={onLogout}
                      className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition-colors cursor-pointer shrink-0 shadow-xs"
                    >
                      Sign Out
                    </button>
                  )}
                </div>
              )}

              {passwordErrorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-700 dark:text-rose-300 font-bold animate-in fade-in shadow-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{passwordErrorMsg}</span>
                </div>
              )}

              {/* Password Change Form */}
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" style={{ color: themeAccentColor }} />
                    <span>Change Account Password</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground italic">
                    Requires current password
                  </span>
                </div>

                <div className="space-y-3.5">
                  {/* Current Password */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-foreground">
                      Current Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative rounded-2xl border border-border/80 bg-card focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showCurrentPassword ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={e => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        required
                        className="w-full pl-10 pr-11 py-3 text-base sm:text-sm font-bold bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 rounded-lg transition-colors cursor-pointer"
                        aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                      >
                        {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* New Password */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-foreground">
                      New Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative rounded-2xl border border-border/80 bg-card focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        placeholder="Create strong new password"
                        required
                        className="w-full pl-10 pr-11 py-3 text-base sm:text-sm font-bold bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 rounded-lg transition-colors cursor-pointer"
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Interactive Password Strength Indicator */}
                    {newPassword && (
                      <div className="space-y-1.5 pt-1 animate-in fade-in">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-muted-foreground">Password Strength:</span>
                          <span className={strengthScore >= 3 ? 'text-emerald-500 font-black' : 'text-amber-500 font-black'}>
                            {strengthLabels[strengthScore]}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-secondary/80 rounded-full overflow-hidden flex gap-1 p-0.5">
                          {[0, 1, 2, 3].map(step => (
                            <div
                              key={step}
                              className={`h-full flex-1 rounded-full transition-all duration-300 ${
                                step <= strengthScore ? strengthColors[strengthScore] : 'bg-transparent'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Confirm New Password */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-foreground">
                      Confirm New Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative rounded-2xl border border-border/80 bg-card focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Re-type new password"
                        required
                        className="w-full pl-10 pr-11 py-3 text-base sm:text-sm font-bold bg-transparent text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 rounded-lg transition-colors cursor-pointer"
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Tactile Requirements Checklist Badges */}
                <div className="p-3.5 sm:p-4 rounded-3xl bg-secondary/30 border border-border/70 space-y-2.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground block">
                    Security Policy Validation
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div
                      className={`flex items-center gap-2 p-2 rounded-xl transition-colors ${
                        hasMinLength
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/25'
                          : 'bg-card border border-border/60 text-muted-foreground'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${hasMinLength ? 'text-emerald-500' : 'opacity-30'}`} />
                      <span>At least 8 characters</span>
                    </div>

                    <div
                      className={`flex items-center gap-2 p-2 rounded-xl transition-colors ${
                        hasLetter
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/25'
                          : 'bg-card border border-border/60 text-muted-foreground'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${hasLetter ? 'text-emerald-500' : 'opacity-30'}`} />
                      <span>Contains at least 1 letter</span>
                    </div>

                    <div
                      className={`flex items-center gap-2 p-2 rounded-xl transition-colors ${
                        hasNumber
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/25'
                          : 'bg-card border border-border/60 text-muted-foreground'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${hasNumber ? 'text-emerald-500' : 'opacity-30'}`} />
                      <span>Contains at least 1 number</span>
                    </div>

                    <div
                      className={`flex items-center gap-2 p-2 rounded-xl transition-colors ${
                        isMatch
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/25'
                          : 'bg-card border border-border/60 text-muted-foreground'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${isMatch ? 'text-emerald-500' : 'opacity-30'}`} />
                      <span>Passwords match</span>
                    </div>

                    <div
                      className={`flex items-center gap-2 sm:col-span-2 p-2 rounded-xl transition-colors ${
                        isDifferentFromCurrent
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/25'
                          : 'bg-card border border-border/60 text-muted-foreground'
                      }`}
                    >
                      <Check className={`w-3.5 h-3.5 shrink-0 ${isDifferentFromCurrent ? 'text-emerald-500' : 'opacity-30'}`} />
                      <span>Differs from current password</span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isChangingPassword || !isPasswordValid}
                    className="w-full sm:w-auto px-6 py-3 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-wider text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all hover:opacity-95 active:scale-95 disabled:opacity-50"
                    style={{
                      background: `linear-gradient(135deg, ${themeAccentSecondary} 0%, ${themeAccentColor} 100%)`
                    }}
                  >
                    {isChangingPassword ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Updating Password...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Update Password</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Security Activity Card */}
              <div className="p-4 sm:p-5 rounded-3xl border border-border/70 bg-secondary/25 space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" style={{ color: themeAccentColor }} />
                  <span>Security Audit &amp; Activity</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                      Last Password Change
                    </span>
                    <span className="font-bold text-foreground mt-0.5 block truncate">
                      {profile.passwordChangedAt
                        ? new Date(profile.passwordChangedAt).toLocaleString()
                        : 'Default credentials'}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-card border border-border/70 shadow-2xs">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                      Session Integrity
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Authenticated Session
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Every password modification and login event is permanently audited in the CHO system audit ledger.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Sticky Docked Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-border/70 bg-secondary/35 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-muted-foreground truncate flex items-center gap-1.5">
            <span className="hidden sm:inline">Signed in as</span>
            <strong className="text-foreground font-mono">@{profile.username || 'user'}</strong>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onLogout && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition-colors flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-secondary hover:bg-secondary/80 text-foreground transition-all cursor-pointer border border-border/50 shadow-2xs active:scale-95"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
