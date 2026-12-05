import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/',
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
