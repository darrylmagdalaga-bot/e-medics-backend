import { API_URL } from '../../app/api-config';
import { UserProfile, ProfileUpdatePayload, PasswordChangePayload, AccountApiResponse } from './types';

function getActiveUserId(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem('pharma_userId') ||
              localStorage.getItem('pharma_userId') ||
              sessionStorage.getItem('userId') ||
              localStorage.getItem('userId');
  const parsed = raw ? parseInt(raw, 10) : null;
  return parsed && !isNaN(parsed) ? parsed : 1;
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Bypass-Tunnel-Reminder': 'true'
  };
  const userId = getActiveUserId();
  if (userId) {
    headers['x-user-id'] = String(userId);
  }
  const token = typeof window !== 'undefined' ? (sessionStorage.getItem('token') || localStorage.getItem('token')) : null;
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function requestWithFallback(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const primaryUrl = `${API_URL}${endpoint}`;
  try {
    const res = await fetch(primaryUrl, options);
    // If 404 on a remote backend, try local relative / proxy URL if running in a browser
    if (res.status === 404 && typeof window !== 'undefined' && primaryUrl.startsWith('http')) {
      const fallbackUrl = endpoint;
      try {
        const fallbackRes = await fetch(fallbackUrl, options);
        if (fallbackRes.ok) return fallbackRes;
      } catch {
        // Fall back to original res
      }
    }
    return res;
  } catch (err) {
    // If network failed on full URL, try local relative proxy
    if (typeof window !== 'undefined' && primaryUrl.startsWith('http')) {
      try {
        return await fetch(endpoint, options);
      } catch {
        // rethrow original
      }
    }
    throw err;
  }
}

export const accountApi = {
  /**
   * Fetch authenticated user's own profile.
   */
  async getProfile(): Promise<UserProfile> {
    const res = await requestWithFallback('/api/account/me', {
      method: 'GET',
      headers: getHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Failed to fetch user profile' }));
      throw new Error(err.error || 'Unable to retrieve your account profile.');
    }
    return res.json();
  },

  /**
   * Update permitted personal profile fields.
   */
  async updateProfile(payload: ProfileUpdatePayload): Promise<AccountApiResponse> {
    const res = await requestWithFallback('/api/account/me', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({ error: 'Failed to update profile' }));
    if (!res.ok) {
      throw new Error(data.error || 'Unable to update your profile. Please try again.');
    }
    return data;
  },

  /**
   * Upload or change profile photo.
   * Accepts base64 data URL string.
   */
  async uploadPhoto(photoBase64: string): Promise<AccountApiResponse> {
    const res = await requestWithFallback('/api/account/me/photo', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ photo: photoBase64 })
    });
    const data = await res.json().catch(() => ({ error: 'Failed to upload photo' }));
    if (!res.ok) {
      throw new Error(data.error || 'Unable to upload profile photo.');
    }
    return data;
  },

  /**
   * Remove current profile photo and restore default avatar.
   */
  async removePhoto(): Promise<AccountApiResponse> {
    const res = await requestWithFallback('/api/account/me/photo', {
      method: 'DELETE',
      headers: getHeaders()
    });
    const data = await res.json().catch(() => ({ error: 'Failed to remove photo' }));
    if (!res.ok) {
      throw new Error(data.error || 'Unable to remove profile photo.');
    }
    return data;
  },

  /**
   * Change account password after verifying current password.
   */
  async changePassword(payload: PasswordChangePayload): Promise<AccountApiResponse> {
    const res = await requestWithFallback('/api/account/me/password', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({ error: 'Failed to change password' }));
    if (!res.ok) {
      throw new Error(data.error || 'Unable to change password. Please check your current password.');
    }
    return data;
  }
};
