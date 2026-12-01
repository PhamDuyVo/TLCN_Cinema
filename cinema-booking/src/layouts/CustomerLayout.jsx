import { Outlet, useLocation } from 'react-router-dom';
import { Suspense, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import Header from '../components/common/Header';
import Footer from '../components/common/Footer';
import AuthPages from '../pages/guest_customer/AuthPages';
import CustomerChatbotWidget from '../components/chat/CustomerChatbotWidget';
import { CinemaPortalProvider } from '../components/common/CinemaPortal';
import { ApertureOpening, ProjectorPageEntrance } from '../components/common/CinemaMotion';
import { RouteTransitionSkeleton } from '../components/common/CinemaStates';
import '../styles/customer-theme.css';

const NAV_ORDER = ['/movies', '/showtimes', '/cinemas', '/promotions'];

function getNavIndex(pathname) {
  return NAV_ORDER.findIndex((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export const CustomerLayout = ({ realLocation }) => {
  const routerLocation = useLocation();
  const location = realLocation || routerLocation;
  const prevIndexRef = useRef(getNavIndex(location.pathname));
  const currentIndex = getNavIndex(location.pathname);
  let navDirection = 0;
  if (prevIndexRef.current !== -1 && currentIndex !== -1 && prevIndexRef.current !== currentIndex) {
    navDirection = currentIndex > prevIndexRef.current ? 1 : -1;
  }
  prevIndexRef.current = currentIndex;

  const isAuthRoute = location.pathname === '/login' || location.pathname === '/register';
  const [gatewayPhase, setGatewayPhase] = useState(() => (isAuthRoute ? 'entering' : 'closed'));
  const prevIsAuthRef = useRef(isAuthRoute);
  if (prevIsAuthRef.current !== isAuthRoute) {
    prevIsAuthRef.current = isAuthRoute;
    const nextPhase = isAuthRoute ? 'entering' : 'exiting';
    if (gatewayPhase !== nextPhase) {
      setGatewayPhase(nextPhase);
    }
  }
  const lastNonAuthPathRef = useRef(isAuthRoute ? '/' : location.pathname);
  if (!isAuthRoute) {
    lastNonAuthPathRef.current = location.pathname;
  }

  const transactional = location.pathname.startsWith('/booking') || location.pathname === '/checkout';
  const routeKey = lastNonAuthPathRef.current;

  return (
    <MotionConfig reducedMotion="never">
      <div className="ute-customer-scope min-h-screen flex flex-col relative selection:bg-[#D71932] selection:text-white">
        <CinemaPortalProvider>
          <ApertureOpening />
          {/* Subtle 35mm cinema film grain texture */}
          <div className="ute-film-grain pointer-events-none fixed inset-0 z-[60]" aria-hidden="true" />
          <Header />
          <main
            inert={isAuthRoute ? true : undefined}
            aria-hidden={isAuthRoute || undefined}
            style={{
              opacity: isAuthRoute ? 0.45 : 1,
              transition: 'opacity 700ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="flex-1 relative z-10"
          >
            <ProjectorPageEntrance
              key={routeKey}
              kind={transactional ? 'transaction' : 'discovery'}
              direction={navDirection}
            >
              <Suspense fallback={<RouteTransitionSkeleton />}>
                <Outlet />
              </Suspense>
            </ProjectorPageEntrance>
          </main>
          <Footer />
          <CustomerChatbotWidget isAuthRoute={isAuthRoute} />
          {gatewayPhase !== 'closed' && (
            <div
              className={`fixed inset-x-0 top-[72px] bottom-0 z-40 overflow-y-auto overflow-x-hidden ${
                gatewayPhase === 'exiting' ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <AuthPages
                realLocation={location}
                gatewayPhase={gatewayPhase}
                onGatewaySettled={() => {
                  setGatewayPhase((cur) =>
                    cur === 'exiting' ? 'closed' : cur === 'entering' ? 'open' : cur
                  );
                }}
              />
            </div>
          )}
        </CinemaPortalProvider>
      </div>
    </MotionConfig>
  );
};

export default CustomerLayout;
