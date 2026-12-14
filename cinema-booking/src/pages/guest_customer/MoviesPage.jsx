import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import MovieCard from '../../components/movie/MovieCard';
import { useCinemaPortal } from '../../components/common/CinemaPortal';
import {
  StaggerGroup,
  StaggerItem,
  CINEMA_EASE,
} from '../../components/common/CinemaMotion';
import {
  CinemaErrorState,
  CinemaEmptyState,
  MovieGridSkeleton,
} from '../../components/common/CinemaStates';
import movieApi from '../../api/movieApi';
import { dataOf, errorMessage } from '../../utils/booking';
import { Search, X } from 'lucide-react';

export default function MoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';

  const [activeTab, setActiveTab] = useState(initialQ ? 'all' : 'now_showing');
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [searchQuery, setSearchQuery] = useState(initialQ);
  const [selectedAge, setSelectedAge] = useState('ALL');
  const [selectedGenre, setSelectedGenre] = useState('ALL');
  const [genres, setGenres] = useState([]);
  const { openPortal } = useCinemaPortal();

  useEffect(() => {
    let active = true;
    movieApi
      .getGenres()
      .then(dataOf)
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const names = list
          .map((g) => (typeof g === 'string' ? g : g?.name))
          .filter(Boolean);
        setGenres(Array.from(new Set(names)));
      })
      .catch(() => {
        // fallback to genres extracted from loaded movies
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const q = searchParams.get('q') || '';
    if (q !== searchQuery) {
      setSearchQuery(q);
      if (q) setActiveTab('all');
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const fetcher =
      activeTab === 'all'
        ? Promise.all([
            movieApi.getAllMovies('now_showing').then(dataOf),
            movieApi.getAllMovies('coming_soon').then(dataOf),
          ]).then(([a, b]) => {
            const map = new Map();
            [...(a || []), ...(b || [])].forEach((m) => map.set(m.id, m));
            return Array.from(map.values());
          })
        : movieApi.getAllMovies(activeTab).then(dataOf);

    fetcher
      .then((data) => {
        if (active) {
          setMovies(data || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(errorMessage(err));
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab, retry]);

  const handleWatchTrailer = (url, title, sourceEl, movie) => {
    openPortal({ movie: movie || { title }, trailerUrl: url, sourceEl });
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    if (val.trim()) {
      setActiveTab('all');
      setSearchParams({ q: val }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const availableGenres =
    genres.length > 0
      ? genres
      : Array.from(
          new Set(
            movies.flatMap((m) =>
              Array.isArray(m.genres)
                ? m.genres.map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
                : []
            )
          )
        ).sort((a, b) => a.localeCompare(b, 'vi'));

  const filteredMovies = movies.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    const movieGenres = Array.isArray(m.genres)
      ? m.genres.map((g) => (typeof g === 'string' ? g : g?.name || '').toLowerCase())
      : [];
    const matchesSearch =
      !q ||
      m.title?.toLowerCase().includes(q) ||
      m.director?.toLowerCase().includes(q) ||
      m.cast?.toLowerCase().includes(q) ||
      movieGenres.some((g) => g.includes(q));

    const matchesAge =
      selectedAge === 'ALL' ||
      (m.ageRating && m.ageRating.toUpperCase() === selectedAge.toUpperCase());

    const matchesGenre =
      selectedGenre === 'ALL' ||
      movieGenres.includes(selectedGenre.toLowerCase());

    return matchesSearch && matchesAge && matchesGenre;
  });

  const statusTabs = [
    { id: 'now_showing', label: 'Đang chiếu' },
    { id: 'coming_soon', label: 'Sắp chiếu' },
    { id: 'all', label: 'Tất cả' },
  ];

  return (
    <div className="min-h-screen text-[#F5F3EF] pb-24">
      {/* Editorial Header */}
      <div className="border-b border-white/8 bg-[#101014] py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <nav aria-label="Đường dẫn" className="text-xs text-[#71717A] mb-3 flex items-center gap-2">
              <Link to="/" className="hover:text-[#F5F3EF] transition">Trang chủ</Link>
              <span>/</span>
              <span className="text-[#F5F3EF]">Phim</span>
            </nav>
            <h1 className="text-3xl sm:text-4xl font-bold text-[#F5F3EF] tracking-tight">
              Danh mục phim chiếu rạp
            </h1>
            <p className="text-sm text-[#A1A1AA] mt-1.5">
              Khám phá các tác phẩm đang công chiếu và sắp ra mắt tại UTE Cinema
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Tìm phim, đạo diễn hoặc diễn viên"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Tìm tên phim, đạo diễn, diễn viên..."
              className="w-full bg-[#17171C] border border-white/10 focus:border-[#D71932] rounded-xl pl-10 pr-9 py-2.5 text-sm text-[#F5F3EF] placeholder-[#71717A] outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                aria-label="Xóa từ khóa"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F3EF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-white/8">
          {/* Status Tabs with Sliding Indicator */}
          <div className="flex items-center gap-1 bg-[#101014] p-1 rounded-xl border border-white/8">
            {statusTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="movies-status-pill"
                      transition={{ duration: 0.25, ease: CINEMA_EASE }}
                      className="absolute inset-0 bg-[#D71932] rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Age Rating Filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-[#71717A] mr-1">Độ tuổi:</span>
            {['ALL', 'P', 'K', 'T13', 'T16', 'T18'].map((age) => (
              <button
                key={age}
                type="button"
                onClick={() => setSelectedAge(age)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  selectedAge === age
                    ? 'bg-[#F5F3EF] text-[#09090B]'
                    : 'bg-[#17171C] text-[#A1A1AA] hover:text-[#F5F3EF] border border-white/8'
                }`}
              >
                {age === 'ALL' ? 'Tất cả' : age}
              </button>
            ))}
          </div>
        </div>

        {/* Genre Filter */}
        {availableGenres.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap py-4 border-b border-white/8">
            <span className="text-xs text-[#71717A] mr-1">Thể loại:</span>
            {['ALL', ...availableGenres].map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  selectedGenre === genre
                    ? 'bg-[#D71932] text-white'
                    : 'bg-[#17171C] text-[#A1A1AA] hover:text-[#F5F3EF] border border-white/8'
                }`}
              >
                {genre === 'ALL' ? 'Tất cả thể loại' : genre}
              </button>
            ))}
          </div>
        )}

        {/* Movie Grid */}
        <div className="mt-8">
          {loading ? (
            <MovieGridSkeleton count={8} />
          ) : error ? (
            <CinemaErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />
          ) : filteredMovies.length > 0 ? (
            <motion.div
              layout
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 sm:gap-6"
            >
              <AnimatePresence initial={false}>
                {filteredMovies.map((movie) => (
                  <motion.div
                    key={movie.id}
                    layout
                    initial={{ opacity: 0, scale: 0.94, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: -8 }}
                    transition={{ duration: 0.36, ease: CINEMA_EASE }}
                  >
                    <MovieCard movie={movie} onWatchTrailer={handleWatchTrailer} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            <CinemaEmptyState
              title="Không tìm thấy phim phù hợp"
              description="Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn bộ lọc độ tuổi."
              onReset={() => {
                handleSearchChange('');
                setSelectedAge('ALL');
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
