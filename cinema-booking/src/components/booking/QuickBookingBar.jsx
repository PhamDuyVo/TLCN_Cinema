import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosClient from '../../api/axiosClient';
import movieApi from '../../api/movieApi';
import showtimeApi from '../../api/showtimeApi';
import { dataOf, serverTime, vietnamDate } from '../../utils/booking';
import { ArrowRight } from 'lucide-react';
import CustomerSelect from '../common/CustomerSelect';

export const QuickBookingBar = () => {
  const navigate = useNavigate();
  const [movies, setMovies] = useState([]);
  const [cinemas, setCinemas] = useState([]);
  const [showtimeResult, setShowtimeResult] = useState({ movieId: '', shows: [] });

  const [selectedCinema, setSelectedCinema] = useState('');
  const [selectedMovie, setSelectedMovie] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedShowtime, setSelectedShowtime] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      movieApi.getAllMovies('now_showing').then(dataOf),
      axiosClient.get('/cinemas').then(dataOf),
    ])
      .then(([movieList, cinemaList]) => {
        if (!active) return;
        setMovies(movieList || []);
        setCinemas(cinemaList || []);
        if (cinemaList && cinemaList.length > 0) {
          setSelectedCinema(String(cinemaList[0].id));
        }
        if (movieList && movieList.length > 0) {
          setSelectedMovie(String(movieList[0].id));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedMovie) return;
    let active = true;
    showtimeApi
      .getShowtimesByMovie(selectedMovie)
      .then(dataOf)
      .then((data) => {
        if (!active) return;
        const upcoming = (data || []).filter(
          (s) => s.status?.toLowerCase() === 'scheduled' && serverTime(s.startTime) > Date.now()
        );
        setShowtimeResult({ movieId: selectedMovie, shows: upcoming });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [selectedMovie]);

  const dayOf = (show) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(serverTime(show.startTime)));

  const showtimes = showtimeResult.movieId === selectedMovie ? showtimeResult.shows : [];
  const filteredShows = showtimes.filter(
    (s) => !selectedCinema || String(s.cinemaId) === String(selectedCinema)
  );

  const availableDates = [...new Set(filteredShows.map(dayOf))].sort();

  const activeDate = availableDates.includes(selectedDate) ? selectedDate : (availableDates[0] || '');

  const availableShowtimes = filteredShows
    .filter((s) => dayOf(s) === activeDate)
    .sort((a, b) => serverTime(a.startTime) - serverTime(b.startTime));

  const activeShowtime = availableShowtimes.some((show) => String(show.id) === selectedShowtime)
    ? selectedShowtime : String(availableShowtimes[0]?.id || '');

  const handleBooking = () => {
    if (activeShowtime) {
      navigate(`/booking/${activeShowtime}`);
    } else if (selectedMovie) {
      navigate(`/movies/${selectedMovie}`);
    } else {
      navigate('/showtimes');
    }
  };

  const formatShowtimeLabel = (s) => {
    const timeStr = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(serverTime(s.startTime)));
    const formatName = s.screenType || s.hallName || '2D';
    return `${timeStr} · ${formatName}`;
  };

  return (
    <section
      aria-label="Đặt vé nhanh"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-20"
    >
      <div className="bg-[#17171C]/95 backdrop-blur-xl border border-white/12 rounded-2xl p-3 sm:p-4 shadow-[0_20px_60px_rgba(0,0,0,0.65)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* 1. Rạp */}
          <div className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#101014] border border-white/8 focus-within:border-white/25 transition">
            <CustomerSelect id="qb-cinema" label="1. Cụm rạp" value={selectedCinema}
              onChange={setSelectedCinema} placeholder="Chọn cụm rạp"
              options={cinemas.map(c => ({ value: c.id, label: c.name }))} />
          </div>

          {/* 2. Phim */}
          <div className="lg:col-span-3 px-3 py-2 rounded-xl bg-[#101014] border border-white/8 focus-within:border-white/25 transition">
            <CustomerSelect id="qb-movie" label="2. Phim đang chiếu" value={selectedMovie}
              onChange={setSelectedMovie} placeholder="Chọn phim"
              options={movies.map(m => ({ value: m.id, label: m.title }))} />
          </div>

          {/* 3. Ngày */}
          <div className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#101014] border border-white/8 focus-within:border-white/25 transition">
            <CustomerSelect id="qb-date" label="3. Ngày chiếu" value={activeDate}
              onChange={setSelectedDate} disabled={!availableDates.length} placeholder="Chưa có lịch"
              options={availableDates.map(day => ({ value: day, label: day === vietnamDate() ? 'Hôm nay' : `${day.slice(8)}/${day.slice(5, 7)}` }))} />
          </div>

          {/* 4. Suất */}
          <div className="lg:col-span-2 px-3 py-2 rounded-xl bg-[#101014] border border-white/8 focus-within:border-white/25 transition">
            <CustomerSelect id="qb-showtime" label="4. Suất chiếu" value={activeShowtime}
              onChange={setSelectedShowtime} disabled={!availableShowtimes.length} placeholder="Chọn ngày khác"
              options={availableShowtimes.map(s => ({ value: s.id, label: formatShowtimeLabel(s) }))} />
          </div>

          {/* Action CTA */}
          <div className="sm:col-span-2 lg:col-span-2">
            <button
              type="button"
              onClick={handleBooking}
              className="w-full h-full min-h-[50px] px-5 py-3 rounded-xl bg-[#D71932] hover:bg-[#E52840] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
            >
              <span>{activeShowtime ? 'Chọn ghế' : 'Xem lịch'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default QuickBookingBar;
