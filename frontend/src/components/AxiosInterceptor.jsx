import { useEffect } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';

const AxiosInterceptor = ({ children }) => {
  const { showToast } = useToast();
  const { clearLocalSession } = useAuth();

  useEffect(() => {
    const responseInterceptor = api.interceptors.response.use(
      (response) => response,
      (error) => {
        const data = error.response?.data || {};
        const message = data.error || data.message || error.message || 'An unexpected error occurred';
        const code = data.code;

        if (code === 'DEVICE_CHANGED') {
          showToast('Signed out: your account signed in on another device.', 'warning');
          clearLocalSession();
          return Promise.reject(error);
        }

        const status = error.response?.status;
        if (status === 401 && localStorage.getItem('twishh_token')) {
          showToast(message || 'Session expired. Please log in again.', 'error');
          clearLocalSession();
          return Promise.reject(error);
        }

        return Promise.reject(error);
      }
    );

    return () => {
      api.interceptors.response.eject(responseInterceptor);
    };
  }, [showToast, clearLocalSession]);

  return children;
};

export default AxiosInterceptor;
