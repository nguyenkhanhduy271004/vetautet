import QRCode from 'qrcode';
import type { OrderDetailWire, PassengerDetailWire } from '../grpc/interfaces/order.interface.js';
import type { Mail } from './mail-sender.service.js';

export interface EmailContext {
  order: OrderDetailWire;
  /** Train and class as they are sold, e.g. "SE1 HAN-SGN - Giường nằm khoang 4". */
  ticketName: string;
  /** Station code -> name. */
  stations: Map<string, string>;
  /** The order's page on the website. */
  orderUrl: string;
}

/** The website's colours (apps/web/src/app/globals.css), written out: mail clients do not support CSS variables. */
const C = {
  navy: '#003c71',
  navyLight: '#e6f0fa',
  accent: '#c2410c',
  text: '#14181f',
  muted: '#5c6573',
  line: '#e1e4e9',
  page: '#f5f6f8',
  panel: '#f9fafb',
  success: '#0d8a4e',
  warning: '#b45309',
  warningLight: '#fef3c7',
};
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MUTED = `color:${C.muted};font-size:13px;line-height:19px`;
/** Outlook ignores divs, so everything is laid out in tables. */
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

const PAYMENT_METHODS: Record<string, string> = {
  VNPAY: 'VNPay',
  MOMO: 'MoMo',
  CREDIT_CARD: 'Thẻ tín dụng / Card',
  CASH: 'Tiền mặt / Cash',
};

/** Shown on the ticket, because the passenger has to prove it at the gate. */
const CONCESSIONS: Record<string, string> = {
  CHILD: 'Trẻ em / Child',
  SENIOR: 'Người cao tuổi / Senior',
  STUDENT: 'Sinh viên / Student',
  DISABLED: 'Người khuyết tật / Disabled',
};

/** Both languages in one mail: orders do not record which one the customer uses. */
export async function ticketEmail(context: EmailContext, codeOf: (passenger: number) => string): Promise<Mail> {
  const { order } = context;
  const { passengers, images } = await validTickets(order, codeOf);

  return {
    subject: `Vé tàu của bạn / Your train tickets - ${order.orderNumber}`,
    images,
    html: page(preheader(context), [
      heading('✓', C.success, 'Đặt vé thành công', 'Your tickets are booked',
        'Cảm ơn bạn. Đơn đã thanh toán và vé đã được phát hành.', 'Your order is paid and your tickets are issued.'),
      details([
        ['Mã đơn / Order', escape(order.orderNumber)],
        ['Tàu / Train', escape(context.ticketName)],
        ...paymentRow(order),
      ], ['Tổng tiền / Total', money(order.totalAmount)]),
      ...passengers.map((p, index) => ticketCard(context, p, `${index + 1}/${passengers.length}`, images[index].cid)),
      note('Khi lên tàu / At the gate',
        'Mỗi hành khách đưa mã QR của mình kèm giấy tờ tùy thân bản gốc. Không chia sẻ mã này cho người khác.',
        'Each passenger shows their own QR code and original ID. Do not share these codes.'),
      button(context.orderUrl),
    ]),
    text: [
      `Đặt vé thành công / Your tickets are issued - ${order.orderNumber}`,
      context.ticketName,
      ...passengers.map(
        (p) => `- ${p.passengerName}: ${route(context, p)}, ${dateTime(p.departureTime)}, ${p.seatClass} ${p.seatNumber}`,
      ),
      `Tổng tiền / Total: ${money(order.totalAmount)}`,
      'Mã QR nằm trong tệp đính kèm / The QR codes are attached.',
      context.orderUrl,
    ].join('\n'),
  };
}

/** The tickets that can still travel, with their QR codes. A ticket keeps its number when others are returned. */
async function validTickets(order: OrderDetailWire, codeOf: (passenger: number) => string) {
  const valid = (order.passengers ?? []).map((p, index) => ({ p, number: index + 1 })).filter(({ p }) => !p.returnedAt);
  const images = await Promise.all(
    valid.map(async ({ number }) => ({
      cid: `ticket-${number}@vetautet`,
      filename: `ve-${order.orderNumber}-${number}.png`,
      content: await QRCode.toBuffer(codeOf(number), { width: 440, margin: 2, errorCorrectionLevel: 'M' }),
    })),
  );
  return { passengers: valid.map(({ p }) => p), images };
}

/** Sent the day before the train leaves. */
export async function reminderEmail(context: EmailContext, codeOf: (passenger: number) => string): Promise<Mail> {
  const { order } = context;
  const { passengers, images } = await validTickets(order, codeOf);
  const departure = dateTime(passengers[0]?.departureTime ?? '');
  return {
    subject: `Nhắc lịch tàu / Your train leaves soon - ${departure}`,
    images,
    html: page(preheader(context), [
      heading('!', C.navy, 'Sắp tới giờ tàu chạy', 'Your train leaves soon',
        `Tàu của bạn khởi hành lúc <strong>${escape(departure)}</strong>.`, `Your train leaves at <strong>${escape(departure)}</strong>.`),
      ...passengers.map((p, index) => ticketCard(context, p, `${index + 1}/${passengers.length}`, images[index].cid)),
      note('Chuẩn bị / Before you go',
        'Có mặt ở ga trước giờ tàu chạy ít nhất 30 phút, mang theo giấy tờ tùy thân bản gốc và giấy tờ ưu đãi nếu có.',
        'Be at the station at least 30 minutes early with your original ID, and proof of your concession if you have one.'),
      button(context.orderUrl),
    ]),
    text: [
      `Tàu của bạn khởi hành lúc ${departure} / Your train leaves at ${departure}`,
      context.ticketName,
      ...passengers.map((p) => `- ${p.passengerName}: ${route(context, p)}, ${p.seatClass} ${p.seatNumber}`),
      context.orderUrl,
    ].join('\n'),
  };
}

/** Some tickets of an order that keeps others. */
export function returnedTicketsEmail(context: EmailContext, quantity: number, refund: string): Mail {
  const { order } = context;
  const [whereVi, whereEn] = refundDestination(order);
  const vi = `Bạn đã trả ${quantity} vé. Mã QR của vé đã trả không còn dùng được, các vé còn lại vẫn đi được bình thường.`;
  const en = `You returned ${quantity} ticket(s). Their QR codes no longer work; your other tickets are still valid.`;
  return {
    subject: `Đã trả ${quantity} vé / Tickets returned - ${order.orderNumber}`,
    images: [],
    html: page(preheader(context), [
      heading('✓', C.navy, 'Trả vé thành công', 'Your tickets are returned', vi, en),
      details([
        ['Mã đơn / Order', escape(order.orderNumber)],
        ['Tàu / Train', escape(context.ticketName)],
      ], ['Hoàn lại / Refund', money(refund)]),
      note(`${capitalize(whereVi)}.`, '', `${capitalize(whereEn)}.`),
      button(context.orderUrl),
    ]),
    text: [`${order.orderNumber} - ${context.ticketName}`, vi, en, `Hoàn lại / Refund: ${money(refund)}, ${whereVi} / ${whereEn}.`, context.orderUrl].join('\n'),
  };
}

export function seatsAvailableEmail(trip: { trainName: string; route: string; departureTime: string; seatClass: string }, tripUrl: string): Mail {
  const line = `${trip.trainName} ${trip.route}, ${dateTime(trip.departureTime)}, ${trip.seatClass}`;
  return {
    subject: `Đã có chỗ trống / Seats available - ${trip.trainName} ${dateTime(trip.departureTime)}`,
    images: [],
    html: page(line, [
      heading('✓', C.success, 'Đã có chỗ trống', 'Seats are available',
        'Chuyến tàu bạn theo dõi vừa có chỗ. Vé bán cho người đặt trước nên hãy đặt sớm.',
        'The train you follow has seats again. They go to whoever books first.'),
      details([
        ['Tàu / Train', escape(trip.trainName)],
        ['Hành trình / Route', escape(trip.route)],
        ['Khởi hành / Departs', escape(dateTime(trip.departureTime))],
        ['Hạng ghế / Class', escape(trip.seatClass)],
      ]),
      button(tripUrl, 'Đặt vé ngay / Book now'),
    ]),
    text: ['Chuyến tàu bạn theo dõi vừa có chỗ / The train you follow has seats again:', line, tripUrl].join('\n'),
  };
}

/** @param by who closed the order: the customer, the railway calling the train off, or a payment that failed */
export function cancellationEmail(context: EmailContext, by: 'customer' | 'trip' | 'failed'): Mail {
  const { order } = context;
  const passengers = (order.passengers ?? []).filter((p) => !p.returnedAt);
  const byCustomer = by === 'customer';
  const [vi, en] = by === 'trip'
    ? ['Rất tiếc, chuyến tàu này đã bị huỷ. Bạn được hoàn toàn bộ tiền vé, không mất phí và không cần làm gì thêm.',
       'Sorry, this train was cancelled. You get a full refund without any fee and do not need to do anything.']
    : byCustomer
    ? ['Vé đã được trả theo yêu cầu của bạn. Mã QR của đơn này không còn dùng được.',
       'Your tickets are returned as you asked. The QR codes of this order no longer work.']
    : ['Rất tiếc, hệ thống không hoàn tất được đơn này nên đơn đã bị huỷ và chưa có vé nào được phát hành.',
       'Sorry, we could not complete this order. It is cancelled and no tickets were issued.'];
  return {
    subject: `Đơn đã huỷ / Order cancelled - ${order.orderNumber}`,
    images: [],
    html: page(preheader(context), [
      byCustomer
        ? heading('✓', C.navy, 'Trả vé thành công', 'Your tickets are returned', vi, en)
        : heading('!', C.warning, by === 'trip' ? 'Chuyến tàu bị huỷ' : 'Đơn đã bị huỷ', by === 'trip' ? 'Your train is cancelled' : 'Your order is cancelled', vi, en),
      refundPanel(order),
      details([
        ['Mã đơn / Order', escape(order.orderNumber)],
        ['Tàu / Train', escape(context.ticketName)],
        ...(passengers.length
          ? [
              ['Hành trình / Route', escape(route(context, passengers[0]))] as Row,
              ['Khởi hành / Departs', escape(dateTime(passengers[0].departureTime))] as Row,
              ['Hành khách / Passengers', passengers.map((p) => escape(withSeat(p))).join('<br>')] as Row,
            ]
          : []),
      ]),
      button(context.orderUrl),
    ]),
    text: [`${order.orderNumber} - ${context.ticketName}`, vi, en, ...refundLines(order), context.orderUrl].join('\n'),
  };
}

export function passwordResetEmail(username: string, resetUrl: string, validMinutes: number): Mail {
  return {
    subject: 'Đặt lại mật khẩu / Reset your password - vetautet.vn',
    images: [],
    html: page(`Liên kết có hiệu lực ${validMinutes} phút`, [
      heading('?', C.navy, 'Đặt lại mật khẩu', 'Reset your password',
        `Có người vừa yêu cầu đặt lại mật khẩu của tài khoản <strong>${escape(username)}</strong>.`,
        `Someone asked to reset the password of <strong>${escape(username)}</strong>.`),
      button(resetUrl, 'Đặt mật khẩu mới / Choose a new password'),
      note('Lưu ý / Note',
        `Liên kết chỉ dùng được một lần, trong ${validMinutes} phút. Nếu không phải bạn yêu cầu, hãy bỏ qua thư này.`,
        `The link works once, for ${validMinutes} minutes. If this was not you, ignore this email.`),
    ]),
    text: [
      `Đặt lại mật khẩu của tài khoản ${username} / Reset the password of ${username}:`,
      resetUrl,
      `Liên kết dùng một lần, trong ${validMinutes} phút / Works once, for ${validMinutes} minutes.`,
    ].join('\n'),
  };
}

const NOT_CHARGED = ['Đơn này chưa bị trừ tiền.', 'You were not charged for this order.'] as const;

function refundLines(order: OrderDetailWire): readonly [string, string] {
  if (!order.refundAmount) return NOT_CHARGED;
  const refund = money(order.refundAmount);
  const fee = returnFee(order);
  const feeVi = fee > 0 ? ` (đã trừ phí trả vé ${money(fee)})` : '';
  const feeEn = fee > 0 ? ` (after a return fee of ${money(fee)})` : '';
  const [whereVi, whereEn] = refundDestination(order);
  return [`Số tiền hoàn lại: ${refund}${feeVi}, ${whereVi}.`, `Refund: ${refund}${feeEn}, ${whereEn}.`];
}

/** What was paid for the tickets that were closed with the order; those returned earlier had their own refund. */
function paidForTickets(order: OrderDetailWire): number {
  const closed = (order.passengers ?? []).filter((p) => !p.returnedAt);
  if (order.exchangeOf || !closed.length) return Number(order.totalAmount);
  return closed.reduce((sum, p) => sum + Number(p.ticketPrice), 0);
}

function returnFee(order: OrderDetailWire): number {
  return paidForTickets(order) - Number(order.refundAmount);
}

function refundDestination(order: OrderDetailWire): [string, string] {
  return order.paymentMethod === 'CASH'
    ? ['nhận tại quầy bán vé', 'paid out at the ticket counter']
    : ['về nguồn thanh toán ban đầu trong 3 đến 7 ngày làm việc', 'to your original payment method within 3 to 7 working days'];
}

// --- Building blocks. `page` stacks them; each one is a full-width table. ---

/** Label and value; the value is HTML, so callers escape it. */
type Row = [label: string, valueHtml: string];

/** `preview` is what inboxes show next to the subject; the mail itself hides it. */
function page(preview: string, blocks: string[]): string {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<style>@media (max-width:520px){.pad{padding-left:20px!important;padding-right:20px!important}.outer{padding:0!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden">${escape(preview)}</div>
<table ${TABLE} bgcolor="${C.page}"><tr><td class="outer" align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table ${TABLE} bgcolor="#ffffff" style="max-width:600px;background:#ffffff;text-align:left;${FONT};font-size:15px;line-height:22px;color:${C.text}">
<tr><td class="pad" bgcolor="${C.navy}" style="padding:18px 32px;background:${C.navy};color:#ffffff;font-size:18px;font-weight:700">vetautet.vn</td></tr>
<tr><td class="pad" style="padding:32px 32px 8px">
${blocks.join('\n')}
</td></tr>
<tr><td class="pad" style="padding:20px 32px 28px;border-top:1px solid ${C.line};${MUTED}">
Cần hỗ trợ? Gọi <a href="tel:19000109" style="color:${C.navy};font-weight:600;text-decoration:none">1900 0109</a>, 6:00 đến 22:00 hằng ngày.<br>
Need help? Call us from 6:00 to 22:00, every day.</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

function preheader(context: EmailContext): string {
  const [first] = context.order.passengers ?? [];
  return first ? `${route(context, first)}, ${dateTime(first.departureTime)}` : context.ticketName;
}

function heading(mark: string, color: string, titleVi: string, titleEn: string, vi: string, en: string): string {
  return `<table ${TABLE} style="margin:0 0 24px"><tr>
<td width="60" valign="top"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="44" height="44" align="center" valign="middle" bgcolor="${color}" style="width:44px;height:44px;border-radius:22px;background:${color};color:#ffffff;font-size:22px;line-height:44px;font-weight:700">${mark}</td></tr></table></td>
<td valign="top"><h1 style="margin:0;font-size:24px;line-height:30px;color:${C.text}">${titleVi}</h1>
<div style="${MUTED}">${titleEn}</div>
<p style="margin:12px 0 0">${vi}<br><span style="${MUTED}">${en}</span></p></td>
</tr></table>`;
}

function details(rows: Row[], total?: Row): string {
  const cell = `padding:10px 0;border-bottom:1px solid ${C.line}`;
  return `<table ${TABLE} style="margin:0 0 24px;border-top:1px solid ${C.line}">
${rows.map(([label, value]) => `<tr><td width="42%" valign="top" style="${cell};${MUTED}">${label}</td><td valign="top" align="right" style="${cell};font-weight:600">${value}</td></tr>`).join('\n')}
${total ? totalRow(total, C.accent) : ''}
</table>`;
}

function totalRow([label, value]: Row, color: string): string {
  return `<tr><td valign="middle" style="padding:14px 0;font-weight:600">${label}</td><td valign="middle" align="right" style="padding:14px 0;font-size:20px;line-height:26px;font-weight:700;color:${color};white-space:nowrap">${value}</td></tr>`;
}

/** A boarding pass like the mobile app's: the trip on top, a tear line, then the passenger next to the QR code. */
function ticketCard(context: EmailContext, p: PassengerDetailWire, position: string, cid: string): string {
  const [time, date] = dateTime(p.departureTime).split(' ');
  const station = 'font-size:22px;line-height:28px;font-weight:700';
  // Two inline blocks sit side by side when there is room and stack on a phone, without media queries.
  return `<table ${TABLE} style="margin:0 0 20px;border:1px solid ${C.line};border-radius:12px;border-collapse:separate">
<tr><td bgcolor="${C.navyLight}" style="padding:10px 20px;background:${C.navyLight};border-radius:11px 11px 0 0;color:${C.navy};font-size:13px;line-height:19px;font-weight:600">Vé / Ticket ${position}</td></tr>
<tr><td style="padding:18px 20px"><table ${TABLE}><tr>
<td width="44%" valign="top" style="${station};color:${C.navy}">${escape(stationName(context, p.departureStation))}</td>
<td width="12%" valign="top" align="center" style="font-size:20px;line-height:28px;color:${C.muted}">→</td>
<td width="44%" valign="top" align="right" style="${station};color:${C.navy}">${escape(stationName(context, p.arrivalStation))}</td>
</tr></table>
<div style="margin-top:8px"><span style="${MUTED}">Khởi hành / Departs</span><br><strong style="font-size:18px;line-height:26px">${escape(time)}</strong>${date ? ` &nbsp;${escape(date)}` : ''}</div></td></tr>
<tr><td style="padding:0 20px"><div style="border-top:2px dashed ${C.line};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:10px 12px 16px;font-size:0">
<!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="300" valign="top"><![endif]-->
<div style="display:inline-block;width:100%;max-width:300px;vertical-align:top;text-align:left;font-size:15px;line-height:22px"><div style="padding:6px 8px">
${field('Hành khách / Passenger', `<strong style="font-size:17px">${escape(p.passengerName)}</strong>`)}
${field('Giấy tờ / ID', escape(maskId(p.passengerId)))}
${field('Chỗ / Seat', `<strong style="font-size:17px">${escape(p.seatNumber || '-')}</strong><br>${escape(p.seatClass)}`)}
${field('Giá vé / Price', `${money(p.ticketPrice)}${CONCESSIONS[p.passengerType] ? `<br>${CONCESSIONS[p.passengerType]}` : ''}`)}
</div></div>
<!--[if mso]></td><td width="208" valign="top"><![endif]-->
<div style="display:inline-block;width:100%;max-width:208px;vertical-align:top;text-align:center"><img src="cid:${cid}" width="200" height="200" alt="Mã QR vé ${position}" style="display:block;margin:0 auto;border:0;font-size:13px"></div>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>`;
}

function field(label: string, valueHtml: string): string {
  return `<div style="margin:0 0 10px"><span style="${MUTED}">${label}</span><br>${valueHtml}</div>`;
}

function refundPanel(order: OrderDetailWire): string {
  if (!order.refundAmount) return note(NOT_CHARGED[0], '', NOT_CHARGED[1]);
  const fee = returnFee(order);
  const [whereVi, whereEn] = refundDestination(order);
  const line = ([label, value]: Row) =>
    `<tr><td style="padding:4px 0;${MUTED}">${label}</td><td align="right" style="padding:4px 0;white-space:nowrap">${value}</td></tr>`;
  return `<table ${TABLE} style="margin:0 0 24px;border:1px solid ${C.line};border-radius:12px;border-collapse:separate"><tr><td bgcolor="${C.panel}" style="padding:14px 20px 16px;background:${C.panel};border-radius:11px">
<table ${TABLE}>
${line(['Đã thanh toán / Paid', money(paidForTickets(order))])}
${fee > 0 ? line(['Phí trả vé / Return fee', `-${money(fee)}`]) : ''}
${totalRow(['Hoàn lại / Refund', money(order.refundAmount)], C.success)}
</table>
<div style="padding-top:12px;border-top:1px solid ${C.line}">${capitalize(whereVi)}.<br><span style="${MUTED}">${capitalize(whereEn)}.</span>${order.exchangeOf ? `<br>Phần đã trả cho vé cũ của đơn ${escape(order.exchangeOf)} được hoàn riêng.<br><span style="${MUTED}">What you paid for the replaced tickets is refunded separately.</span>` : ''}</div>
</td></tr></table>`;
}

function note(title: string, vi: string, en: string): string {
  return `<table ${TABLE} style="margin:0 0 24px"><tr><td bgcolor="${C.warningLight}" style="padding:14px 20px;background:${C.warningLight};border-radius:12px"><strong>${title}</strong><br>${vi ? `${vi}<br>` : ''}<span style="${MUTED}">${en}</span></td></tr></table>`;
}

function button(url: string, label = 'Xem đơn hàng / View order'): string {
  return `<table ${TABLE} style="margin:0 0 24px"><tr><td align="center" bgcolor="${C.navy}" style="border-radius:8px;background:${C.navy}"><a href="${escape(url)}" style="display:block;padding:14px 20px;color:#ffffff;font-weight:600;text-decoration:none">${label}</a></td></tr></table>`;
}

function paymentRow({ paymentMethod }: OrderDetailWire): Row[] {
  return paymentMethod ? [['Thanh toán / Payment', escape(PAYMENT_METHODS[paymentMethod] ?? paymentMethod)]] : [];
}

/** An order cancelled early may have no seats yet. */
function withSeat(p: PassengerDetailWire): string {
  return p.seatNumber ? `${p.passengerName} (${p.seatNumber})` : p.passengerName;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function stationName({ stations }: EmailContext, code: string): string {
  return stations.get(code) ?? code;
}

function route(context: EmailContext, p: PassengerDetailWire): string {
  return `${stationName(context, p.departureStation)} → ${stationName(context, p.arrivalStation)}`;
}

/** Java sends Vietnam time without a zone; parsing it as a Date would shift it by the server's zone. */
function dateTime(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(iso ?? '');
  return match ? `${match[4]} ${match[3]}/${match[2]}/${match[1]}` : '-';
}

function money(amount: string | number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(amount))} ₫`;
}

/** Enough to match a passenger to their papers, useless to whoever else reads the mail. */
function maskId(id: string): string {
  return id.length > 3 ? '*'.repeat(id.length - 3) + id.slice(-3) : id;
}

function escape(value: string): string {
  return (value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
