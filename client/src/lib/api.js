import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000
});

export function errorMessage(error) {
  return error.response?.data?.message ||
    'Something went wrong. Please try again.';
}

export default api;
