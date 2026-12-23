import { api } from './api';

export const getErrorMessage = (error, fallback = 'Terjadi kesalahan pada sistem') => {
  return error?.response?.data?.message || error?.message || fallback;
};

export const requestGet = async (url, params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
  const { data } = await api.get(url, { params: cleanParams });
  return data;
};

export const requestPost = async (url, payload = {}) => {
  const { data } = await api.post(url, payload);
  return data;
};

export const requestPut = async (url, payload = {}) => {
  const { data } = await api.put(url, payload);
  return data;
};

export const requestDelete = async (url) => {
  const { data } = await api.delete(url);
  return data;
};

export const requestFormData = async (url, formData, method = 'post') => {
  const { data } = await api({
    method,
    url,
    data: formData,
  });
  return data;
};
