package com.cinema.booking.service;
import com.cinema.booking.dto.BookingDtos.HoldDto;
import com.cinema.booking.dto.SeatStatusEvent;
import com.cinema.booking.entity.*;
import com.cinema.booking.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;
@Service @RequiredArgsConstructor @Transactional
public class HoldService {
 private final ShowtimeRepository showtimes;
 private final SeatRepository seats;
 private final ShowtimeSeatRepository inventory;
 private final HoldSessionRepository sessions;
 private final TicketRepository tickets;
 private final ApplicationEventPublisher events;

 @Value("${app.booking.payment-timeout-minutes:15}")
 private int paymentTimeoutMinutes = 15;

 private int timeoutMinutes() {
  return paymentTimeoutMinutes > 0 ? paymentTimeoutMinutes : 15;
 }
 public Showtime lock(Long id) {
  if(id==null) throw new IllegalArgumentException("showtimeId is required");
  return showtimes.lockById(id).orElseThrow(()->new IllegalArgumentException("Showtime not found"));
 }
 public void bookable(Showtime s) {
  if(!"scheduled".equalsIgnoreCase(s.getStatus()) || s.getHall()==null || !"active".equalsIgnoreCase(s.getHall().getStatus()) || !s.getStartTime().isAfter(LocalDateTime.now()))
   throw new IllegalArgumentException("Showtime is not open for booking");
 }
 public List<Seat> validateSeats(Showtime s,List<Long> ids,boolean emptyAllowed) {
  if(ids==null || (!emptyAllowed && ids.isEmpty()) || ids.size()>20 || ids.stream().anyMatch(Objects::isNull) || new HashSet<>(ids).size()!=ids.size())
   throw new IllegalArgumentException("Provide distinct seatIds (1-20 seats)");
  List<Seat> result=seats.findByIdIn(ids);
  if(result.size()!=ids.size() || result.stream().anyMatch(x-> !Objects.equals(x.getHallId(),s.getHall().getId()) || !"active".equalsIgnoreCase(x.getStatus())))
   throw new IllegalArgumentException("Seat unavailable or outside showtime room");
  return result;
 }
 public static boolean activeTicket(Ticket t) {
  if (t == null || t.getStatus() == null) return false;
  if (!List.of("PENDING","PENDING_PAYMENT","PAID","CHECKED_IN","VALID","USED").contains(t.getStatus().toUpperCase(Locale.ROOT))) {
   return false;
  }
  if (t.getBooking() != null && t.getBooking().getStatus() != null) {
   String bs = t.getBooking().getStatus().toUpperCase(Locale.ROOT);
   if ("CANCELLED".equals(bs) || "EXPIRED".equals(bs) || "REFUNDED".equals(bs)) {
    return false;
   }
  }
  return true;
 }
 public HoldDto get(Long id,Long user) {
  requireUser(user);
  lock(id);
  cleanupExpiredSessionIfAny(id, user);
  return snapshot(id,user);
 }
 public HoldDto put(Long id,Long user,List<Long> ids) {
  requireUser(user); Showtime show=lock(id); bookable(show); validateSeats(show,ids,true);
  LocalDateTime now=LocalDateTime.now();
  HoldSession session=sessions.findByShowtimeIdAndUserId(id,user).orElse(null);
  if(session==null || !session.getExpiresAt().isAfter(now)) {
   if(ids.isEmpty()) {
    cleanupExpiredSessionIfAny(id, user);
    return snapshot(id,user);
   }
   if(session==null) { session=new HoldSession(); session.setShowtimeId(id); session.setUserId(user); }
   session.setExpiresAt(now.plusMinutes(timeoutMinutes()).withNano(0)); sessions.save(session);
  }
  List<ShowtimeSeat> rows=inventory.findByShowtimeId(id);
  Set<Long> booked=new HashSet<>(); tickets.findByShowtimeId(id).stream().filter(HoldService::activeTicket).forEach(t->booked.add(t.getSeat().getId()));
  for(Long seat:ids) {
   ShowtimeSeat row=rows.stream().filter(r->r.getSeatId().equals(seat)).findFirst().orElse(null);
   if(booked.contains(seat) || (row!=null && live(row,now) && !user.equals(row.getHeldByUserId())))
    throw new IllegalArgumentException("Seat already booked or held");
  }
  List<Long> previouslyHeld = rows.stream()
      .filter(r -> user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
      .map(ShowtimeSeat::getSeatId).toList();
  for(ShowtimeSeat row:rows) if(user.equals(row.getHeldByUserId()) && "held".equals(row.getStatus())) release(row);
  for(Long seat:ids) {
   ShowtimeSeat row=rows.stream().filter(r->r.getSeatId().equals(seat)).findFirst().orElseGet(ShowtimeSeat::new);
   row.setShowtimeId(id); row.setSeatId(seat); row.setStatus("held"); row.setHeldByUserId(user); row.setHoldExpiresAt(session.getExpiresAt()); inventory.save(row);
  }
  List<Long> unselected = previouslyHeld.stream().filter(s -> !ids.contains(s)).toList();
  if (!unselected.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, unselected, "AVAILABLE", null, null));
  }
  if (!ids.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, ids, "HOLDING", user, session.getExpiresAt()));
  }
  return snapshot(id,user);
 }
 public HoldDto delete(Long id,Long user) {
  requireUser(user); lock(id);
  List<Long> released = inventory.findByShowtimeId(id).stream()
      .filter(r->user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
      .map(ShowtimeSeat::getSeatId).toList();
  inventory.findByShowtimeId(id).stream().filter(r->user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus())).forEach(this::release);
  if (!released.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, released, "AVAILABLE", null, null));
  }
  return snapshot(id,user);
 }
 public HoldDto startCheckoutHold(Long id, Long user, List<Long> ids) {
  requireUser(user);
  Showtime show = lock(id);
  bookable(show);
  validateSeats(show, ids, false);
  LocalDateTime now = LocalDateTime.now();
  List<ShowtimeSeat> rows = inventory.findByShowtimeId(id);
  Set<Long> booked = new HashSet<>();
  tickets.findByShowtimeId(id).stream().filter(HoldService::activeTicket).forEach(t -> booked.add(t.getSeat().getId()));
  Set<Long> heldByOthers = new HashSet<>();
  for (ShowtimeSeat row : rows) {
   if (live(row, now) && !user.equals(row.getHeldByUserId())) {
    heldByOthers.add(row.getSeatId());
   }
  }
  for (Long seat : ids) {
   if (booked.contains(seat) || heldByOthers.contains(seat)) {
    throw new IllegalArgumentException("Seat already booked or held");
   }
  }
  validateNoSingleSeatGap(show, ids, booked, heldByOthers);
  HoldSession session = sessions.findByShowtimeIdAndUserId(id, user).orElse(null);
  if (session == null) {
   session = new HoldSession();
   session.setShowtimeId(id);
   session.setUserId(user);
  }
  session.setExpiresAt(now.plusMinutes(timeoutMinutes()).withNano(0));
  sessions.save(session);
  List<Long> previouslyHeld = rows.stream()
      .filter(r -> user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
      .map(ShowtimeSeat::getSeatId).toList();
  for (ShowtimeSeat row : rows) {
   if (user.equals(row.getHeldByUserId()) && "held".equals(row.getStatus())) release(row);
  }
  for (Long seat : ids) {
   ShowtimeSeat row = rows.stream().filter(r -> r.getSeatId().equals(seat)).findFirst().orElseGet(ShowtimeSeat::new);
   row.setShowtimeId(id);
   row.setSeatId(seat);
   row.setStatus("held");
   row.setHeldByUserId(user);
   row.setHoldExpiresAt(session.getExpiresAt());
   inventory.save(row);
  }
  List<Long> unselected = previouslyHeld.stream().filter(s -> !ids.contains(s)).toList();
  if (!unselected.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, unselected, "AVAILABLE", null, null));
  }
  if (!ids.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, ids, "HOLDING", user, session.getExpiresAt()));
  }
  return snapshot(id, user);
 }
 public HoldDto cancelHold(Long id, Long user) {
  requireUser(user);
  lock(id);
  List<ShowtimeSeat> rows = inventory.findByShowtimeId(id);
  List<Long> released = rows.stream()
      .filter(r -> user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
      .map(ShowtimeSeat::getSeatId).toList();
  rows.stream()
      .filter(r -> user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
      .forEach(this::release);
  sessions.findByShowtimeIdAndUserId(id, user).ifPresent(s -> {
   sessions.delete(s);
   sessions.flush();
  });
  if (!released.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, released, "AVAILABLE", null, null));
  }
  return snapshot(id, user);
 }
 private void validateNoSingleSeatGap(Showtime show, List<Long> selectedIds, Set<Long> booked, Set<Long> heldByOthers) {
  if (selectedIds == null || selectedIds.isEmpty()) return;
  Set<Long> selectedSet = new HashSet<>(selectedIds);
  List<Seat> hallSeats = seats.findByHallIdOrderBySeatRowAscSeatColAsc(show.getHall().getId());
  Map<String, List<Seat>> byRow = new LinkedHashMap<>();
  for (Seat s : hallSeats) {
   byRow.computeIfAbsent(s.getSeatRow(), k -> new ArrayList<>()).add(s);
  }
  for (List<Seat> rowSeats : byRow.values()) {
   if (rowSeats.stream().noneMatch(s -> selectedSet.contains(s.getId()))) continue;
   rowSeats.sort(Comparator.comparingInt(s -> s.getLayoutCol() != null ? s.getLayoutCol() : s.getSeatCol()));
   List<List<Seat>> blocks = new ArrayList<>();
   List<Seat> currentBlock = new ArrayList<>();
   Integer prevCol = null;
   for (Seat s : rowSeats) {
    int col = s.getLayoutCol() != null ? s.getLayoutCol() : s.getSeatCol();
    if (prevCol != null && col - prevCol > 1) {
     blocks.add(currentBlock);
     currentBlock = new ArrayList<>();
    }
    currentBlock.add(s);
    prevCol = col;
   }
   if (!currentBlock.isEmpty()) blocks.add(currentBlock);
   for (List<Seat> block : blocks) {
    if (block.stream().noneMatch(s -> selectedSet.contains(s.getId()))) continue;
    int i = 0;
    while (i < block.size()) {
     if (isEmptySeat(block.get(i), selectedSet, booked, heldByOthers)) {
      int start = i;
      while (i < block.size() && isEmptySeat(block.get(i), selectedSet, booked, heldByOthers)) {
       i++;
      }
      int end = i - 1;
      if (start == end) {
       boolean leftSelected = start > 0 && selectedSet.contains(block.get(start - 1).getId());
       boolean rightSelected = end < block.size() - 1 && selectedSet.contains(block.get(end + 1).getId());
       if (leftSelected || rightSelected) {
        throw new IllegalArgumentException("Vui lòng không chừa 1 ghế trống bên trái hoặc bên phải của các ghế bạn đã chọn");
       }
      }
     } else {
      i++;
     }
    }
   }
  }
 }
 private boolean isEmptySeat(Seat s, Set<Long> selectedSet, Set<Long> booked, Set<Long> heldByOthers) {
  return "active".equalsIgnoreCase(s.getStatus())
      && !selectedSet.contains(s.getId())
      && !booked.contains(s.getId())
      && !heldByOthers.contains(s.getId());
 }
 private void release(ShowtimeSeat r) { r.setStatus("available"); r.setHeldByUserId(null); r.setHoldExpiresAt(null); inventory.save(r); }
 public static boolean live(ShowtimeSeat r,LocalDateTime now) { return "held".equals(r.getStatus()) && r.getHoldExpiresAt()!=null && r.getHoldExpiresAt().isAfter(now); }
 private HoldDto snapshot(Long id,Long user) {
  LocalDateTime now=LocalDateTime.now(); HoldSession s=sessions.findByShowtimeIdAndUserId(id,user).orElse(null);
  List<Long> ids=inventory.findByShowtimeId(id).stream().filter(r->user.equals(r.getHeldByUserId()) && live(r,now)).map(ShowtimeSeat::getSeatId).sorted().toList();
  return new HoldDto(id,ids,s==null?null:s.getExpiresAt(),now,s==null?"NONE":s.getExpiresAt().isAfter(now)?"ACTIVE":"EXPIRED");
 }
 public LocalDateTime verify(Long id,Long user,List<Long> ids) {
  HoldDto h=snapshot(id,user);
  if(!"ACTIVE".equals(h.status()) || !new HashSet<>(h.seatIds()).equals(new HashSet<>(ids))) throw new IllegalArgumentException("Hold expired or selection does not match your hold");
  if(tickets.findByShowtimeIdAndSeatIdIn(id,ids).stream().anyMatch(HoldService::activeTicket)) throw new IllegalArgumentException("Seat already booked");
  return h.expiresAt();
 }
 public void consume(Long id,Long user) {
  List<Long> consumed = inventory.findByShowtimeId(id).stream()
      .filter(r->user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
      .map(ShowtimeSeat::getSeatId).toList();
  inventory.findByShowtimeId(id).stream().filter(r->user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus())).forEach(r->{r.setStatus("booked");r.setHeldByUserId(null);r.setHoldExpiresAt(null);inventory.save(r);});
  sessions.findByShowtimeIdAndUserId(id, user).ifPresent(s -> {
   sessions.delete(s);
   sessions.flush();
  });
  if (!consumed.isEmpty() && events != null) {
   events.publishEvent(new SeatStatusEvent(id, consumed, "BOOKED", user, null));
  }
 }
 private void cleanupExpiredSessionIfAny(Long id, Long user) {
  LocalDateTime now = LocalDateTime.now();
  HoldSession session = sessions.findByShowtimeIdAndUserId(id, user).orElse(null);
  if (session != null && !session.getExpiresAt().isAfter(now)) {
   List<ShowtimeSeat> rows = inventory.findByShowtimeId(id);
   List<Long> released = rows.stream()
       .filter(r -> user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
       .map(ShowtimeSeat::getSeatId).toList();
   rows.stream()
       .filter(r -> user.equals(r.getHeldByUserId()) && "held".equals(r.getStatus()))
       .forEach(this::release);
   sessions.delete(session);
   sessions.flush();
   if (!released.isEmpty() && events != null) {
    events.publishEvent(new SeatStatusEvent(id, released, "AVAILABLE", null, null));
   }
  }
 }
 public static void requireUser(Long user) { if(user==null) throw new IllegalArgumentException("Authentication required"); }
}
