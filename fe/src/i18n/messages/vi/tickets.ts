// Vietnamese strings for the "tickets" namespace (source of truth: en/tickets.ts must have the same keys).
const tickets = {
  list: {
    title: "Vé lẻ và đợt mở bán Flash Sale",
    subtitle: "Chọn vé đang mở bán theo từng hạng chỗ hoặc đợt ưu đãi",
    searchByStation: "Tìm theo ga đi / ga đến",
    tabs: {
      all: "Tất cả vé",
      flash: "Đang Flash Sale",
      available: "Còn vé mở bán"
    },
    searchPlaceholder: "Tìm tên vé hoặc mô tả…",
    emptyTitle: "Chưa có vé phù hợp",
    emptyDescription: "Hãy thử đổi bộ lọc hoặc quay lại tìm chuyến theo tuyến ga.",
    code: "Mã #{id}",
    flashLimited: "Giá Flash Sale có hạn",
    stockLabel: "Tồn kho mở bán",
    stockRemaining: "Còn {available} / {initial}",
    viewDetail: "Xem chi tiết",
    bookNow: "Đặt vé ngay"
  },
  status: {
    onSale: "Đang mở bán",
    paused: "Tạm ngưng"
  },
  detail: {
    checkingSession: "Đang kiểm tra phiên đăng nhập…",
    backToList: "Quay lại danh sách vé mở bán",
    ticketCode: "Mã vé #{id}",
    flashPrice: "Giá Flash Sale",
    decreaseQuantity: "Giảm số lượng",
    increaseQuantity: "Tăng số lượng",
    stockRemaining: "Tồn kho còn lại",
    saleWindow: "Thời gian mở bán: {start} → {end}",
    chooseSeats: "Chọn chỗ ngồi",
    recipientSection: "Thông tin người nhận & ghi chú",
    recipientName: "Tên người nhận",
    recipientNamePlaceholder: "VD: Nguyễn Văn An",
    contact: "Liên hệ",
    contactPlaceholder: "Số điện thoại hoặc email",
    terminalId: "Mã quầy (Terminal ID)",
    optional: "(tùy chọn)",
    orderNotes: "Ghi chú đơn hàng",
    passengersSection: "Thông tin hành khách ({count})",
    passengerN: "Hành khách {n}",
    fullName: "Họ và tên",
    idNumber: "Số CMND/CCCD",
    seatClass: "Hạng ghế",
    departureStation: "Ga đi",
    arrivalStation: "Ga đến",
    seatNumberOf: "Số ghế hành khách {n}",
    seatNumber: "Số ghế",
    seatNotChosen: "Chưa chọn",
    seatAuto: "Tự động",
    departureTime: "Giờ khởi hành",
    paymentSection: "Thanh toán & nhận vé",
    paymentMethod: "Phương thức thanh toán",
    deliveryMethod: "Hình thức nhận vé",
    summary: "Tóm tắt đơn vé",
    product: "Sản phẩm",
    unitPrice: "Đơn giá",
    quantity: "Số lượng",
    flashSavings: "Tiết kiệm Flash Sale",
    total: "Tổng thanh toán",
    soldOut: "Đã hết vé",
    submitting: "Đang đặt vé…",
    submit: "Đặt vé và thanh toán",
    secureRedirect: "Chuyển hướng tự động tới trang thanh toán an toàn",
    seatsRequired: "Vui lòng chọn đủ số ghế hoặc bật chế độ để hệ thống tự chọn chỗ.",
    orderNotAccepted: "Đơn đặt vé chưa được chấp nhận"
  }
};

export default tickets;
