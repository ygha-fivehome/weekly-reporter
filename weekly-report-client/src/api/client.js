import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,        // 세션 쿠키 자동 전송
  headers: { 'Content-Type': 'application/json' },
});

export default api;
