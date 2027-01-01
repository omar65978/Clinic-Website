import axios from 'axios';
import { createMockAdapter } from './mockBackend';

// Base API URL, overridden by local .env. When it is empty the app runs against the
// built-in demo backend in ./mockBackend so every screen works without an external API.
const BASE_URL = import.meta.env.VITE_API_BASE_URL;

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  },
  ...(BASE_URL ? {} : { adapter: createMockAdapter() })
});

// Request interceptor to automatically add token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor for handling global errors (like 401 Unauthorized)
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized (e.g., redirect to login or clear token)
      console.error('Unauthorized access - perhaps redirect to login');
      localStorage.removeItem('auth_token');
    }
    return Promise.reject(error);
  }
);
