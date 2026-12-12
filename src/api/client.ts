import axios from 'axios';
import { isMotor } from '../lib/business';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 10000,
});

// Tells the server to read and write motor data
apiClient.interceptors.request.use((config) => {
  if (isMotor()) config.headers['X-Business'] = 'motor';
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    // Return standard data payload if it matches { success, data }
    if (response.data && response.data.success !== undefined) {
      return response.data;
    }
    return response;
  },
  (error) => {
    return Promise.reject(error.response?.data || { success: false, message: error.message });
  }
);
