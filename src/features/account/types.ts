export interface UserProfile {
  userId: number;
  username: string;
  fullName: string;
  email: string;
  contactNumber: string;
  profilePhotoUrl: string | null;
  role: string;
  department: string;
  locationId: number | null;
  locationName: string;
  isActive: boolean;
  dateCreated: string;
  lastLogin?: string | null;
  passwordChangedAt?: string | null;
  updatedAt?: string | null;
}

export interface ProfileUpdatePayload {
  fullName: string;
  email?: string;
  contactNumber?: string;
}

export interface PasswordChangePayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface AccountApiResponse<T = any> {
  success?: boolean;
  message?: string;
  error?: string;
  profile?: UserProfile;
  profilePhotoUrl?: string | null;
}
