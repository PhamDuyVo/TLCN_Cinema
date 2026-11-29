import AdminLoginPage from '../admin/AdminLoginPage';
import StaffPosPage from './StaffPosPage';
import StaffCheckInPage from './StaffCheckInPage';
import StaffLookupPage from './StaffLookupPage';

export const StaffLoginPage = () => <AdminLoginPage portal="staff" />;
export const PosBookingPage = () => <StaffPosPage />;
export const QrCheckInPage = () => <StaffCheckInPage />;
export const TicketLookupPage = () => <StaffLookupPage />;
