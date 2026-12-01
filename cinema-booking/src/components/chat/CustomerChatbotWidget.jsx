import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Send, Sparkles, Trash2, X } from 'lucide-react';
import { toast } from 'react-toastify';
import aiChatApi from '../../api/aiChatApi';
import useAuth from '../../hooks/useAuth';
import { useWatchlist } from '../../context/WatchlistContext';
import { useCinemaPortal } from '../common/CinemaPortal';
import { ROLES } from '../../utils/constants';
import { dataOf, errorMessage } from '../../utils/booking';
import { CINEMA_EASE } from '../common/CinemaMotion';
import ChatRichCards from './ChatRichCards';

const SESSION_KEY = 'ute_ai_chat_session_id';
const GUEST_MSGS_KEY = 'ute_ai_chat_guest_msgs';

function getOrCreateSessionId() {
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `ute-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `ute-${Date.now()}`;
  }
}

function buildWelcomeMessage(isCustomer) {
  const quickReplies = [
    'Phim đang chiếu',
    'Suất chiếu hôm nay',
    'Khuyến mãi hot',
    'Combo bắp nước',
  ];
  if (isCustomer) {
    quickReplies.push('Vé của tôi');
  }
  return {
    id: 'welcome',
    role: 'assistant',
    text:
      'Xin chào! Tôi là **Trợ lý AI UTE Cinema**.\n' +
      'Bạn muốn tìm phim đang chiếu, tra cứu suất chiếu hôm nay, lấy mã giảm giá hay kiểm tra vé của mình?',
    cards: [],
    actions: [],
    quickReplies,
  };
}

function parsePageContext(pathname) {
  const movieMatch = pathname.match(/^\/movies\/(\d+)/);
  const cinemaMatch = pathname.match(/^\/cinemas\/(\d+)/);
  return {
    currentPath: pathname,
    currentMovieId: movieMatch ? Number(movieMatch[1]) : null,
    currentCinemaId: cinemaMatch ? Number(cinemaMatch[1]) : null,
  };
}

function FormattedMessageText({ text }) {
  if (!text) return null;
  const lines = String(text).split('\n');
  return (
    <div className="space-y-1 text-[13px] leading-relaxed break-words">
      {lines.map((line, lineIdx) => {
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={lineIdx} className={line.trim() === '' ? 'h-1' : ''}>
            {parts.map((part, partIdx) => {
              if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                return (
                  <strong key={partIdx} className="font-semibold text-white">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              return <span key={partIdx}>{part}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function CustomerChatbotWidget({ isAuthRoute = false }) {
  const { user } = useAuth();
  const { isWishlisted, toggleWatchlist } = useWatchlist();
  const { openPortal } = useCinemaPortal();
  const location = useLocation();
  const navigate = useNavigate();

  const isAllowedRole = !user || user.role === ROLES.CUSTOMER;
  const isCustomer = Boolean(user && user.role === ROLES.CUSTOMER);
  const userId = user?.id ?? null;

  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState(() => getOrCreateSessionId());
  const [messages, setMessages] = useState(() => [buildWelcomeMessage(isCustomer)]);
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [historyLoadedForUser, setHistoryLoadedForUser] = useState(undefined);
  const [providerLabel, setProviderLabel] = useState('AI Assistant');

  const scrollEndRef = useRef(null);
  const inputRef = useRef(null);
  const prevUserIdRef = useRef(userId);

  // Reset conversation state cleanly on login / logout / account switch
  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      setHistoryLoadedForUser(undefined);
      setMessages([buildWelcomeMessage(Boolean(userId && user?.role === ROLES.CUSTOMER))]);
    }
  }, [userId, user?.role]);

  // Load guest messages from sessionStorage on initial mount when not logged in
  useEffect(() => {
    if (isCustomer) return;
    try {
      const raw = sessionStorage.getItem(GUEST_MSGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [isCustomer]);

  // Persist guest messages in sessionStorage
  useEffect(() => {
    if (isCustomer) return;
    try {
      sessionStorage.setItem(GUEST_MSGS_KEY, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage errors
    }
  }, [messages, isCustomer]);

  // Load persistent customer chat history once when widget opens
  useEffect(() => {
    if (!isOpen || !isCustomer || !userId || historyLoadedForUser === userId) return;
    let active = true;
    aiChatApi
      .getHistory(sessionId)
      .then(dataOf)
      .then((items) => {
        if (!active) return;
        setHistoryLoadedForUser(userId);
        if (Array.isArray(items) && items.length > 0) {
          const hydrated = [buildWelcomeMessage(true)];
          items.forEach((item) => {
            hydrated.push({
              id: `u-${item.id}`,
              role: 'user',
              text: item.userMessage,
            });
            hydrated.push({
              id: `a-${item.id}`,
              role: 'assistant',
              text: item.aiResponse,
              cards: [],
              actions: [],
              quickReplies: [],
            });
          });
          setMessages(hydrated);
        }
      })
      .catch(() => {
        if (active) setHistoryLoadedForUser(userId);
      });
    return () => {
      active = false;
    };
  }, [isOpen, isCustomer, userId, sessionId, historyLoadedForUser]);

  // Scroll to bottom when messages or typing state changes
  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, isOpen]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const pageContext = useMemo(() => parsePageContext(location.pathname), [location.pathname]);

  const sendPrompt = useCallback(
    async (rawText) => {
      const text = (rawText ?? inputValue).trim();
      if (!text || sending) return;

      const userMsg = {
        id: `user-${Date.now()}`,
        role: 'user',
        text,
      };
      setMessages((prev) => [...prev, userMsg]);
      if (rawText == null) {
        setInputValue('');
      }
      setSending(true);

      try {
        const res = await aiChatApi.sendMessage({
          message: text,
          sessionId,
          context: pageContext,
        });
        const data = dataOf(res);
        if (data?.sessionId && data.sessionId !== sessionId) {
          setSessionId(data.sessionId);
          try {
            localStorage.setItem(SESSION_KEY, data.sessionId);
          } catch {
            // ignore
          }
        }
        if (data?.provider) {
          setProviderLabel(data.provider === 'gemini' ? 'Gemini AI' : 'Mock Gemini');
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `bot-${data?.logId || Date.now()}`,
            role: 'assistant',
            text: data?.reply || 'Mình đã xử lý yêu cầu của bạn.',
            cards: data?.cards || [],
            actions: data?.actions || [],
            quickReplies: data?.quickReplies || [],
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: `Xin lỗi, mình chưa kết nối được máy chủ trợ lý (${errorMessage(err)}). Bạn vui lòng thử lại sau nhé.`,
            cards: [],
            actions: [],
            quickReplies: ['Phim đang chiếu', 'Suất chiếu hôm nay'],
          },
        ]);
      } finally {
        setSending(false);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    },
    [inputValue, sending, sessionId, pageContext]
  );

  const handleClearChat = useCallback(async () => {
    if (isCustomer) {
      try {
        await aiChatApi.clearHistory(sessionId);
      } catch {
        // Still clear local UI state
      }
    } else {
      try {
        sessionStorage.removeItem(GUEST_MSGS_KEY);
      } catch {
        // ignore
      }
    }
    setMessages([buildWelcomeMessage(isCustomer)]);
    toast.success('Đã làm mới cuộc trò chuyện.');
  }, [isCustomer, sessionId]);

  const handleAction = useCallback(
    async (action) => {
      if (!action?.type) return;
      switch (action.type) {
        case 'NAVIGATE':
          navigate(action.target || '/');
          if (typeof window !== 'undefined' && window.innerWidth < 640) {
            setIsOpen(false);
          }
          break;
        case 'BOOK_SHOWTIME':
          if (!user) {
            toast.info('Vui lòng đăng nhập để chọn ghế và đặt vé.');
            navigate('/login', { state: { from: { pathname: action.target } } });
          } else {
            navigate(action.target);
          }
          if (typeof window !== 'undefined' && window.innerWidth < 640) {
            setIsOpen(false);
          }
          break;
        case 'OPEN_TRAILER':
          openPortal({
            movie: action.payload?.movie || { title: 'Trailer phim' },
            trailerUrl: action.target,
          });
          break;
        case 'ADD_WATCHLIST': {
          const movieId = action.payload?.movieId || Number(action.target);
          if (!user) {
            toast.info('Vui lòng đăng nhập để lưu phim vào danh sách muốn xem.');
            navigate('/login');
            return;
          }
          if (!movieId) return;
          try {
            const added = await toggleWatchlist(movieId);
            if (added === true) toast.success('Đã thêm vào Phim muốn xem!');
            else if (added === false) toast.info('Đã bỏ khỏi Phim muốn xem.');
          } catch (err) {
            toast.error(errorMessage(err));
          }
          break;
        }
        case 'COPY_VOUCHER':
          try {
            await navigator.clipboard?.writeText(action.target);
            toast.success(`Đã sao chép mã ${action.target}`);
          } catch {
            toast.info(`Mã ưu đãi: ${action.target}`);
          }
          break;
        case 'SEND_PROMPT':
          sendPrompt(action.target || action.label);
          break;
        default:
          break;
      }
    },
    [navigate, user, openPortal, toggleWatchlist, sendPrompt]
  );

  if (!isAllowedRole || isAuthRoute) {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label="Trợ lý AI UTE Cinema"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.24, ease: CINEMA_EASE }}
            className="mb-3 w-[calc(100vw-2rem)] sm:w-[400px] h-[min(78vh,620px)] rounded-2xl bg-[#17181B]/95 backdrop-blur-xl border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 bg-[#202126] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#D71932]/20 border border-[#D71932]/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#D71932]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#F5F3EF] truncate">
                      Trợ lý UTE Cinema
                    </h2>
                    <span className="rounded-full bg-white/8 border border-white/10 px-2 py-0.5 text-[10px] font-medium text-[#C0B9B0]">
                      {providerLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#AAA49D] truncate">
                    Tìm phim, lịch chiếu, ưu đãi &amp; ví vé nhanh
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleClearChat}
                  title="Làm mới cuộc trò chuyện"
                  aria-label="Làm mới cuộc trò chuyện"
                  className="p-1.5 rounded-lg text-[#AAA49D] hover:text-[#F5F3EF] hover:bg-white/8 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Đóng hộp chat"
                  aria-label="Đóng trợ lý AI"
                  className="p-1.5 rounded-lg text-[#AAA49D] hover:text-[#F5F3EF] hover:bg-white/8 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${
                        isUser
                          ? 'bg-[#D71932] text-white rounded-br-md shadow-sm'
                          : 'bg-[#292A30] text-[#F5F3EF] border border-white/10 rounded-bl-md'
                      }`}
                    >
                      <FormattedMessageText text={msg.text} />

                      {!isUser && (
                        <ChatRichCards
                          cards={msg.cards}
                          onAction={handleAction}
                          isWishlisted={isWishlisted}
                        />
                      )}

                      {!isUser && Array.isArray(msg.actions) && msg.actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-white/10">
                          {msg.actions.map((act, idx) => (
                            <button
                              key={`${act.type}-${idx}`}
                              type="button"
                              onClick={() => handleAction(act)}
                              className="rounded-lg bg-white/8 hover:bg-[#D71932] border border-white/12 hover:border-[#D71932] px-2.5 py-1 text-[11px] font-medium text-[#F5F3EF] transition cursor-pointer"
                            >
                              {act.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {!isUser && Array.isArray(msg.quickReplies) && msg.quickReplies.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2 max-w-[92%]">
                        {msg.quickReplies.map((qr, idx) => (
                          <button
                            key={`${qr}-${idx}`}
                            type="button"
                            disabled={sending}
                            onClick={() => sendPrompt(qr)}
                            className="rounded-full bg-[#202126] hover:bg-[#D71932]/20 border border-white/14 hover:border-[#D71932]/50 px-2.5 py-1 text-[11px] text-[#C0B9B0] hover:text-[#F5F3EF] transition cursor-pointer disabled:opacity-50"
                          >
                            {qr}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-start">
                  <div className="rounded-2xl rounded-bl-md bg-[#292A30] border border-white/10 px-3.5 py-2.5 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C0B9B0] animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C0B9B0] animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C0B9B0] animate-bounce" />
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt();
              }}
              className="p-3 bg-[#202126] border-t border-white/10 flex items-center gap-2 shrink-0"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                maxLength={1000}
                placeholder="Hỏi phim, suất chiếu, khuyến mãi..."
                aria-label="Nhập câu hỏi cho trợ lý AI"
                disabled={sending}
                className="flex-1 min-w-0 bg-[#17181B] border border-white/12 focus:border-[#D71932] rounded-xl px-3.5 py-2 text-xs text-[#F5F3EF] placeholder-[#AAA49D] outline-none transition disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !inputValue.trim()}
                aria-label="Gửi tin nhắn"
                className="w-9 h-9 rounded-xl bg-[#D71932] hover:bg-[#E52840] disabled:opacity-45 disabled:hover:bg-[#D71932] text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Thu gọn trợ lý AI UTE Cinema' : 'Mở trợ lý AI UTE Cinema'}
        aria-expanded={isOpen}
        className="group relative flex items-center gap-2 rounded-full bg-[#D71932] hover:bg-[#E52840] text-white px-4 py-3 shadow-[0_12px_32px_rgba(215,25,50,0.45)] border border-white/15 transition-transform active:scale-95 cursor-pointer"
      >
        {isOpen ? (
          <X className="w-5 h-5" />
        ) : (
          <>
            <MessageCircle className="w-5 h-5" />
            <span className="hidden sm:inline text-xs font-semibold tracking-wide">
              Trợ lý AI
            </span>
          </>
        )}
      </button>
    </div>
  );
}
