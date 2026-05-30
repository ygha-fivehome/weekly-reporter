import api from './client';

export const getMembers  = ()            => api.get('/auth/members');
export const login       = (user_id, pin) => api.post('/auth/login', { user_id, pin });
export const logout      = ()            => api.post('/auth/logout');
