import api from './client';

export const getResetPreview = ()     => api.get('/admin/reset/preview');
export const resetData       = ()     => api.delete('/admin/reset', { data: { confirm: '초기화' } });
export const getResetLogs    = ()     => api.get('/admin/reset/logs');
