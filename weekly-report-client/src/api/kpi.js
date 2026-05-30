import api from './client';

export const getGoals    = (params) => api.get('/kpi/goals', { params });
export const saveGoals   = (body)   => api.put('/kpi/goals', body);
export const getActuals  = (params) => api.get('/kpi/actuals', { params });
export const saveActuals = (body)   => api.post('/kpi/actuals', body);
export const getTeamKpi  = (params) => api.get('/kpi/team', { params });
