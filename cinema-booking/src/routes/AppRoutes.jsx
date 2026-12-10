import { lazy, Suspense, useRef, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import CustomerLayout from '../layouts/CustomerLayout';
import StaffLayout from '../layouts/StaffLayout';
import AdminLayout from '../layouts/AdminLayout';
import ProtectedRoute from './ProtectedRoute';
import { ROLES } from '../utils/constants';

const HomePage = lazy(() => import('../pages/guest_customer/HomePage'));
const MoviesPage = lazy(() => import('../pages/guest_customer/MoviesPage'));
const MovieDetailPage = lazy(() => import('../pages/guest_customer/MovieDetailPage'));
const BookingSeatPage = lazy(() => import('../pages/guest_customer/BookingSeatPage'));
const CheckoutPage = lazy(() => import('../pages/guest_customer/CheckoutPage'));
const BookingSuccessPage = lazy(() => import('../pages/guest_customer/BookingSuccessPage'));
const AuthPages = lazy(() => import('../pages/guest_customer/AuthPages'));
const ShowtimesPage = lazy(() => import('../pages/guest_customer/ShowtimesPage'));
const CinemasPage = lazy(() => import('../pages/guest_customer/CinemasPage'));
const CinemaDetailPage = lazy(() => import('../pages/guest_customer/CinemaDetailPage'));
const PromotionsPage = lazy(() => import('../pages/guest_customer/PromotionsPage'));
const MyCinemaPage = lazy(() => import('../pages/guest_customer/MyCinemaPage'));

const AdminLoginPage = lazy(() => import('../pages/admin/AdminLoginPage'));
const ManageMediaLibraryPage = lazy(() => import('../pages/admin/ManageMediaLibraryPage'));
const ManageCombosPage = lazy(() => import('../pages/admin/ManageCombosPage'));
const staffPage = name => lazy(() => import('../pages/staff/StaffPages').then(module => ({ default: module[name] })));
const adminPage = name => lazy(() => import('../pages/admin/AdminPages').then(module => ({ default: module[name] })));
const StaffLoginPage = staffPage('StaffLoginPage');
const PosBookingPage = staffPage('PosBookingPage');
const QrCheckInPage = staffPage('QrCheckInPage');
const TicketLookupPage = staffPage('TicketLookupPage');
const DashboardPage = adminPage('DashboardPage');
const ManageMoviesPage = adminPage('ManageMoviesPage');
const ManageShowtimesPage = adminPage('ManageShowtimesPage');
const ManageCinemasPage = adminPage('ManageCinemasPage');
const ManageUsersPage = adminPage('ManageUsersPage');
const ManagePromotionsPage = adminPage('ManagePromotionsPage');
const ManageBookingsPage = adminPage('ManageBookingsPage');

export const AppRoutes = () => {
  const location = useLocation();
  const hostname = window.location.hostname;
  const isSubdomain = hostname === 'admin.cinema.localhost' || hostname === 'staff.cinema.localhost';
  const portal = hostname === 'admin.cinema.localhost' ? 'admin' : hostname === 'staff.cinema.localhost' ? 'staff' : 'customer';

  const showCustomer = !isSubdomain || portal === 'customer';
  const showStaff = !isSubdomain || portal === 'staff';
  const showAdmin = !isSubdomain || portal === 'admin';

  useEffect(() => {
    if (!showCustomer) return undefined;
    const timer = setTimeout(() => {
      import('../pages/guest_customer/MoviesPage');
      import('../pages/guest_customer/MovieDetailPage');
      import('../pages/guest_customer/ShowtimesPage');
      import('../pages/guest_customer/CinemasPage');
      import('../pages/guest_customer/PromotionsPage');
      ['/images/auth-cinema-backdrop.jpg', '/images/cinema-hall-editorial.jpg'].forEach((src) => {
        const img = new Image();
        img.src = src;
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [showCustomer]);

  const isPublicCustomerRoute =
    location.pathname === '/' ||
    location.pathname === '/movies' ||
    location.pathname.startsWith('/movies/') ||
    location.pathname === '/showtimes' ||
    location.pathname === '/cinemas' ||
    location.pathname === '/promotions';

  const lastPublicLocationRef = useRef({ pathname: '/', search: '', hash: '', state: null, key: 'default' });
  if (showCustomer && isPublicCustomerRoute) {
    lastPublicLocationRef.current = location;
  }

  const isCustomerAuthRoute =
    showCustomer && (location.pathname === '/login' || location.pathname === '/register');

  return (
    <Suspense fallback={<div role="status" className="p-8">Đang tải trang…</div>}>
    <Routes location={isCustomerAuthRoute ? lastPublicLocationRef.current : location}>
      {/* 1. Customer & Guest Routes */}
      {showCustomer && <Route element={<CustomerLayout realLocation={location} />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/movies" element={<MoviesPage />} />
        <Route path="/movies/:id" element={<MovieDetailPage />} />
        <Route path="/showtimes" element={<ShowtimesPage />} />
        <Route path="/cinemas" element={<CinemasPage />} />
        <Route path="/cinemas/:id" element={<CinemaDetailPage />} />
        <Route path="/promotions" element={<PromotionsPage />} />
        <Route path="/login" element={<AuthPages />} />
        <Route path="/register" element={<AuthPages />} />

        {/* Protected Customer Routes */}
        <Route element={<ProtectedRoute allowedRoles={[ROLES.CUSTOMER]} />}>
          <Route path="/booking/:showtimeId" element={<BookingSeatPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/booking-success" element={<BookingSuccessPage />} />
          <Route path="/my-cinema" element={<MyCinemaPage defaultTab="overview" />} />
          <Route path="/profile" element={<MyCinemaPage defaultTab="overview" />} />
          <Route path="/my-tickets" element={<MyCinemaPage defaultTab="tickets" />} />
        </Route>
      </Route>}

      {/* 2. Staff Routes */}
      {showStaff && <>
      <Route path="/staff/login" element={<StaffLoginPage />} />
      <Route element={<ProtectedRoute allowedRoles={[ROLES.STAFF]} loginPath="/staff/login" deniedPath="/staff/login" />}>
        <Route element={<StaffLayout />}>
          <Route path="/staff/pos" element={<PosBookingPage />} />
          <Route path="/staff/checkin" element={<QrCheckInPage />} />
          <Route path="/staff/lookup" element={<TicketLookupPage />} />
        </Route>
      </Route>
      </>}

      {/* 3. Admin Routes */}
      {showAdmin && <>
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} loginPath="/admin/login" deniedPath="/admin/login" />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<DashboardPage />} />
          <Route path="/admin/movies" element={<ManageMoviesPage />} />
          <Route path="/admin/showtimes" element={<ManageShowtimesPage />} />
          <Route path="/admin/cinemas" element={<ManageCinemasPage />} />
          <Route path="/admin/combos" element={<ManageCombosPage />} />
          <Route path="/admin/media" element={<ManageMediaLibraryPage />} />
          <Route path="/admin/users" element={<ManageUsersPage />} />
          <Route path="/admin/promotions" element={<ManagePromotionsPage />} />
          <Route path="/admin/bookings" element={<ManageBookingsPage />} />
        </Route>
      </Route>
      </>}

      <Route path="*" element={<Navigate to={portal === 'admin' ? '/admin' : portal === 'staff' ? '/staff/pos' : '/'} replace />} />
    </Routes>
    </Suspense>
  );
};

export default AppRoutes;
