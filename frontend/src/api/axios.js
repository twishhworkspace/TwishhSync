import axios from 'axios';

const fallbackApiUrl = typeof window !== 'undefined'
  ? (/^\/sync(\/|$)/.test(window.location.pathname)
      ? '/api/sync/'
      : `${window.location.protocol}//${window.location.hostname}:5000/api/`)
  : 'http://localhost:5000/api/';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || fallbackApiUrl,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'X-Requested-With': 'XMLHttpRequest'
  }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('twishh_token');
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
    config.headers['X-Access-Token'] = token;
  }
  const deviceId = localStorage.getItem('twishh_device_id');
  if (deviceId) {
    config.headers['X-Device-Id'] = deviceId;
  }
  return config;
});

export default api;
