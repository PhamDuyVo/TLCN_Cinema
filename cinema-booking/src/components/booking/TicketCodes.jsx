import { QRCodeSVG } from 'qrcode.react';

export default function TicketCodes({ booking }) {
  if (!['PAID', 'CHECKED_IN'].includes(booking.status?.toUpperCase())) {
    return (
      <p className="text-amber-400 mt-4 text-xs">
        QR vào rạp chỉ khả dụng sau khi thanh toán được xác nhận.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
      {(booking.tickets || []).map((ticket) => (
        <div
          key={ticket.id || ticket.ticketCode}
          className="bg-[#F5F3EF] text-[#09090B] rounded-xl p-4 text-center flex flex-col items-center justify-between border border-white/20"
        >
          <p className="font-mono-code font-bold text-sm mb-2">Ghế {ticket.seatNumber}</p>
          {ticket.qrPayload && ticket.status?.toUpperCase() === 'PAID' ? (
            <QRCodeSVG
              value={ticket.qrPayload}
              size={150}
              marginSize={3}
              title={`QR vé ghế ${ticket.seatNumber}`}
            />
          ) : (
            <p className="text-xs font-medium py-6 text-zinc-600">
              {ticket.status?.toUpperCase() === 'CHECKED_IN' ? 'Vé đã sử dụng' : 'QR chưa khả dụng'}
            </p>
          )}
          <p className="text-[11px] font-mono-code text-zinc-600 mt-2 break-all">
            {ticket.ticketCode}
          </p>
        </div>
      ))}
    </div>
  );
}
