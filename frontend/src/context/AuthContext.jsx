import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import api from '../api/axios';
import { offlineStore } from '../utils/offlineStore';

const AuthContext = createContext();

function getOrCreateSyncDeviceId() {
  let id = localStorage.getItem('twishh_device_id');
  if (!id) {
    const rand = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Math.random().toString(36).substring(2, 15)}-${Date.now()}`;
    id = `TS-${rand}`;
    localStorage.setItem('twishh_device_id', id);
  }
  return id;
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('twishh_token');
      const cached = localStorage.getItem('twishh_user');
      if (token && cached) {
        return JSON.parse(cached);
      }
    } catch (e) {
      console.warn('Failed to parse cached user:', e);
    }
    return null;
  });

  const [loading, setLoading] = useState(() => {
    const token = localStorage.getItem('twishh_token');
    const cached = localStorage.getItem('twishh_user');
    if (!token) return false;
    if (token && cached) return false;
    return true;
  });

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem('twishh_token');
    localStorage.removeItem('twishh_user');
    localStorage.removeItem('twishh_last_email');
    localStorage.removeItem('activeView');
    setUser(null);
  }, []);

  useEffect(() => {
    const initSession = async () => {
      // Preserve/restore bound deviceId across localStorage & IndexedDB
      const idbDeviceId = await offlineStore.getDeviceId();
      let deviceId = localStorage.getItem('twishh_device_id');
      if (idbDeviceId && !deviceId) {
        deviceId = idbDeviceId;
        localStorage.setItem('twishh_device_id', deviceId);
      } else {
        deviceId = getOrCreateSyncDeviceId();
        if (!idbDeviceId || idbDeviceId !== deviceId) {
          await offlineStore.setDeviceId(deviceId);
        }
      }

      const token = localStorage.getItem('twishh_token');
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await api.get('auth/profile');
        if (response.data && response.data.id) {
          setUser(response.data);
          localStorage.setItem('twishh_user', JSON.stringify(response.data));
        } else {
          clearLocalSession();
        }
      } catch (error) {
        // Invalidate local session only if token/device was revoked or suspended (401/403)
        if (error.response && (error.response.status === 401 || error.response.status === 403)) {
          clearLocalSession();
        }
      } finally {
        setLoading(false);
      }
    };

    initSession();
  }, [clearLocalSession]);

  useEffect(() => {
    if (user) {
      const hasPasskey = (user.authenticators && user.authenticators.length > 0) || user.hasPasskey === true;
      localStorage.setItem('has_passkey', hasPasskey ? 'true' : 'false');
      if (user.email) {
        localStorage.setItem('last_login_username', user.email);
      } else if (user.mobileNumber) {
        localStorage.setItem('last_login_username', user.mobileNumber);
      }
    }
  }, [user]);

  const refreshUser = useCallback(async () => {
    try {
      const response = await api.get('auth/profile');
      if (response.data && response.data.id) {
        setUser(response.data);
        localStorage.setItem('twishh_user', JSON.stringify(response.data));
      }
      return response.data;
    } catch (error) {
      console.error('Failed to refresh user profile:', error);
      return null;
    }
  }, []);

  const ensureDeviceId = async () => {
    const idbId = await offlineStore.getDeviceId();
    const lsId = localStorage.getItem('twishh_device_id');
    const resolved = idbId || lsId || getOrCreateSyncDeviceId();
    localStorage.setItem('twishh_device_id', resolved);
    if (idbId !== resolved) await offlineStore.setDeviceId(resolved);
    return resolved;
  };

  const login = async (email, password) => {
    const deviceId = await ensureDeviceId();
    const response = await api.post('auth/login', { email, password, deviceId });

    if (response.data.token) {
      localStorage.setItem('twishh_token', response.data.token);
    }
    if (response.data.user) {
      localStorage.setItem('twishh_user', JSON.stringify(response.data.user));
      setUser(response.data.user);
    }
    return response.data;
  };

  const loginWithPasskey = async (email, credential) => {
    const deviceId = await ensureDeviceId();
    const response = await api.post('auth/passkey/login-verify', { email, credential, deviceId });

    if (response.data.token) {
      localStorage.setItem('twishh_token', response.data.token);
    }
    if (response.data.user) {
      localStorage.setItem('twishh_user', JSON.stringify(response.data.user));
      setUser(response.data.user);
    }
    return response.data;
  };

  const verifyOTP = async (email, otp) => {
    const deviceId = await ensureDeviceId();
    const response = await api.post('auth/verify-otp', { email, otp, deviceId });

    if (response.data.token) {
      localStorage.setItem('twishh_token', response.data.token);
    }
    if (response.data.user) {
      localStorage.setItem('twishh_user', JSON.stringify(response.data.user));
      setUser(response.data.user);
    }
    return response.data.user;
  };

  const resendOTP = async (email) => {
    const deviceId = await ensureDeviceId();
    const response = await api.post('auth/resend-otp', { email, deviceId });
    return response.data;
  };

  const forgotPassword = async (email) => {
    const response = await api.post('auth/forgot-password', { email });
    return response.data;
  };

  const resetPasswordWithOTP = async (email, otp, newPassword) => {
    const response = await api.post('auth/reset-password-otp', { email, otp, newPassword });
    return response.data;
  };

  const setSession = (userData) => {
    if (userData) {
      localStorage.setItem('twishh_user', JSON.stringify(userData));
    }
    setUser(userData);
  };

  const signup = async (data) => {
    const deviceId = await ensureDeviceId();
    const response = await api.post('auth/register-company', { ...data, deviceId });

    if (response.data.token) {
      localStorage.setItem('twishh_token', response.data.token);
    }
    if (response.data.user) {
      localStorage.setItem('twishh_user', JSON.stringify(response.data.user));
      setUser(response.data.user);
    }
    return response.data.user;
  };

  const logout = useCallback(async () => {
    try {
      await api.post('auth/logout');
    } catch {
      // Proceed with local cleanup even if server unreachable
    } finally {
      localStorage.removeItem('twishh_token');
      localStorage.removeItem('twishh_user');
      localStorage.removeItem('twishh_last_email');
      localStorage.removeItem('has_passkey');
      localStorage.removeItem('activeView');
      // Intentionally preserve twishh_device_id so same-device re-login does not require OTP
      setUser(null);
      window.location.reload();
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, loginWithPasskey, signup, logout, verifyOTP, resendOTP, forgotPassword, resetPasswordWithOTP, setSession, refreshUser, clearLocalSession, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
