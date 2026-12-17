import axios from 'axios';
import { supabase } from './supabase';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001/api',
  timeout: 15000,
});

api.interceptors.request.use(async (config) => {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (data.session?.access_token) config.headers.Authorization = 'Bearer ' + data.session.access_token;
  return config;
});

api.interceptors.response.use((response) => response, (failure) => {
  const status = failure.response?.status;
  const message = failure.response?.data?.error ||
    (failure.code === 'ECONNABORTED' ? 'The request timed out' : 'Unable to reach the document server');
  throw Object.assign(new Error(message), { status });
});

export const documentsKey = (userId) => ['documents', userId];
export const documentKey = (userId, id) => ['document', userId, id];
export const sharesKey = (userId, id) => ['shares', userId, id];
export const documentsApi = {
  list: ({ signal } = {}) => api.get('/documents', { signal }).then((res) => res.data),
  get: (id, signal) => api.get('/documents/' + id, { signal }).then((res) => res.data),
  create: (data) => api.post('/documents', data).then((res) => res.data),
  update: (id, data) => api.patch('/documents/' + id, data).then((res) => res.data),
  delete: (id) => api.delete('/documents/' + id),
  shares: (id, signal) => api.get('/documents/' + id + '/share', { signal }).then((res) => res.data),
  share: (id, email) => api.post('/documents/' + id + '/share', { email }),
  revoke: (id, shareId) => api.delete('/documents/' + id + '/share/' + shareId),
  import: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/documents/import', formData).then((res) => res.data);
  },
};
