import axiosClient from './axiosClient';

export const staffApi = {
  getMe: (params) => axiosClient.get('/staff/me', { params }),
  getShowtimes: (params) => axiosClient.get('/staff/pos/showtimes', { params }),
  lookupCustomer: (q) => axiosClient.get('/staff/pos/customers/lookup', { params: { q } }),
  createPosBooking: (data) => axiosClient.post('/staff/pos/bookings', data),
  getShiftSummary: (params) => axiosClient.get('/staff/pos/shift-summary', { params }),
  inspectCheckIn: (code) => axiosClient.get('/staff/checkin/inspect', { params: { code } }),
  confirmCheckIn: (ticketIds) => axiosClient.post('/staff/checkin/confirm', { ticketIds }),
  searchBookings: (q) => axiosClient.get('/staff/bookings/search', { params: q ? { q } : undefined }),
  confirmCounterPayment: (id, data) => axiosClient.post(`/staff/bookings/${id}/confirm-payment`, data),
  deliverCombos: (id) => axiosClient.post(`/staff/bookings/${id}/deliver-combos`),
  resendEmail: (id, email) =>
    axiosClient.post(`/staff/bookings/${id}/resend-email`, email ? { email } : {}),
  getCombos: () => axiosClient.get('/staff/pos/combos'),
  toggleComboAvailability: (id, isAvailable) =>
    axiosClient.patch(`/staff/pos/combos/${id}/availability`, { isAvailable }),
};

export default staffApi;
