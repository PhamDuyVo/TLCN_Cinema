import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import myCinemaApi from '../api/myCinemaApi';
import useAuth from '../hooks/useAuth';

const WatchlistContext = createContext({
  watchlistIds: [],
  isWishlisted: () => false,
  toggleWatchlist: async () => false,
  refreshWatchlist: async () => {},
  busyIds: {},
});

export function WatchlistProvider({ children }) {
  const { user } = useAuth();
  const [watchlistIds, setWatchlistIds] = useState([]);
  const [busyIds, setBusyIds] = useState({});

  const refreshWatchlist = useCallback(async () => {
    if (!user) {
      setWatchlistIds([]);
      return;
    }
    try {
      const res = await myCinemaApi.getWatchlistIds();
      if (res?.success && Array.isArray(res.data)) {
        setWatchlistIds(res.data.map(Number));
      }
    } catch {
      // Keep previous state silently on background sync errors
    }
  }, [user]);

  useEffect(() => {
    refreshWatchlist();
  }, [refreshWatchlist]);

  const isWishlisted = useCallback(
    (movieId) => watchlistIds.includes(Number(movieId)),
    [watchlistIds]
  );

  const toggleWatchlist = useCallback(
    async (movieId) => {
      const id = Number(movieId);
      if (!user || !id || busyIds[id]) return null;
      const currentlyIn = watchlistIds.includes(id);
      setBusyIds((prev) => ({ ...prev, [id]: true }));
      setWatchlistIds((prev) =>
        currentlyIn ? prev.filter((item) => item !== id) : [...prev, id]
      );
      try {
        if (currentlyIn) {
          await myCinemaApi.removeFromWatchlist(id);
          return false;
        }
        await myCinemaApi.addToWatchlist(id);
        return true;
      } catch (err) {
        // Revert optimistic update
        setWatchlistIds((prev) =>
          currentlyIn ? [...prev, id] : prev.filter((item) => item !== id)
        );
        throw err;
      } finally {
        setBusyIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    },
    [user, watchlistIds, busyIds]
  );

  return (
    <WatchlistContext.Provider
      value={{ watchlistIds, isWishlisted, toggleWatchlist, refreshWatchlist, busyIds }}
    >
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist() {
  return useContext(WatchlistContext);
}
