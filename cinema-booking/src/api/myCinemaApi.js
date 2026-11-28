import axiosClient from './axiosClient';

const myCinemaApi = {
  getOverview: () => axiosClient.get('/my-cinema/overview'),
  getTickets: () => axiosClient.get('/my-cinema/tickets'),
  getPassport: () => axiosClient.get('/my-cinema/passport'),
  getRecap: () => axiosClient.get('/my-cinema/recap'),

  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post('/my-cinema/avatar/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
  },
  deleteAvatar: () => axiosClient.delete('/my-cinema/avatar'),

  requestPasswordOtp: (currentPassword) =>
    axiosClient.post('/my-cinema/security/password/request-otp', { currentPassword }),
  confirmPasswordOtp: (payload) =>
    axiosClient.post('/my-cinema/security/password/confirm', payload),

  getSessions: () => axiosClient.get('/my-cinema/security/sessions'),
  revokeSession: (sessionId) => axiosClient.delete(`/my-cinema/security/sessions/${sessionId}`),
  revokeOtherSessions: () => axiosClient.post('/my-cinema/security/sessions/revoke-others'),

  getWatchlist: () => axiosClient.get('/watchlist'),
  getWatchlistIds: () => axiosClient.get('/watchlist/ids'),
  addToWatchlist: (movieId) => axiosClient.post(`/watchlist/${movieId}`),
  removeFromWatchlist: (movieId) => axiosClient.delete(`/watchlist/${movieId}`),
};

export default myCinemaApi;
