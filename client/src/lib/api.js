import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 60000
});

export function errorMessage(error) {
  return error.response?.data?.message ||
    error.message ||
    'Something went wrong';
}

export default api;
