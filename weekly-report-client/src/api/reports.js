import api from './client';

export const getReports       = (params)          => api.get('/reports', { params });
export const getReport        = (yearWeek)         => api.get(`/reports/${yearWeek}`);
export const saveReport       = (body)             => api.post('/reports', body);
export const updateReport     = (id, body)         => api.patch(`/reports/${id}`, body);
export const getTeamReports   = (params)           => api.get('/reports/team/all', { params });
export const getTeamReport    = (userId, yearWeek) => api.get(`/reports/team/${userId}/${yearWeek}`);
