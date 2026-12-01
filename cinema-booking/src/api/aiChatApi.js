import axiosClient from './axiosClient';

export const aiChatApi = {
  sendMessage: (payload) => axiosClient.post('/ai/chat', payload, { timeout: 20000 }),
  getHistory: (sessionId) =>
    axiosClient.get('/ai/history', {
      params: sessionId ? { sessionId } : {},
    }),
  clearHistory: (sessionId) =>
    axiosClient.delete('/ai/history', {
      params: sessionId ? { sessionId } : {},
    }),
};

export default aiChatApi;
