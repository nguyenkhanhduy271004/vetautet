// Vietnamese strings for the "home" namespace (source of truth: en/home.ts must have the same keys).
const home = {
  hero: {
    title: "Vé tàu Tết và vé tàu hỏa trên toàn tuyến Bắc – Nam",
    subtitle: "Tra lịch trình theo từng ga, so sánh giá vé theo ngày và giữ chỗ ngay khi đặt",
  },
  ticket: {
    header: "Vé hành khách",
    origin: "Ga đi",
    destination: "Ga đến",
    chooseOrigin: "Chọn ga đi",
    chooseDestination: "Chọn ga đến",
    date: "Ngày đi",
    coach: "Toa",
    seat: "Chỗ",
    stampLine1: "Vé",
    stampLine2: "Tết",
  },
  tabs: { byRoute: "Tìm theo tuyến", flashSale: "Vé Flash Sale" },
  errors: {
    chooseStations: "Vui lòng chọn ga đi và ga đến.",
    sameStation: "Ga đi và ga đến không được trùng nhau.",
    chooseDate: "Vui lòng chọn ngày đi.",
  },
  map: {
    title: "Quê bạn ở tỉnh nào?",
    subtitle: "Chọn tỉnh trên bản đồ hoặc trong danh sách để tìm ga gần nhất",
    province: "Tỉnh, thành phố",
    choose: "Chọn tỉnh, thành phố",
    inside: "Có ga {station} ngay trong tỉnh.",
    nearest: "Ga gần nhất: {station}, khoảng {km} km đường chim bay.",
    setFrom: "Đi từ {station}",
    setTo: "Đến {station}",
  },
  suggestedRoutes: "Tuyến gợi ý",
  pillars: {
    pricing: {
      title: "Giá vé minh bạch",
      description: "Giá niêm yết và giá Flash Sale hiển thị rõ, không phụ phí ẩn khi thanh toán",
    },
    hold: {
      title: "Giữ chỗ ngay khi đặt",
      description: "Kiểm tra số chỗ còn lại theo từng hạng ghế và giữ chỗ ngay khi tạo đơn",
    },
    payment: {
      title: "VNPay, MoMo, thẻ hoặc tiền mặt",
      description: "Chọn cách thanh toán phù hợp, xác nhận trực tiếp trên trang",
    },
    tracking: {
      title: "Theo dõi đơn đến khi có vé",
      description: "Trạng thái đơn cập nhật tự động cho đến khi vé được phát hành",
    },
  },
  promo: {
    label: "Khuyến mãi",
    kind: {
      FLASH_SALE: "Flash sale",
      SPECIAL_EVENT: "Sự kiện",
    },
    days: "{count} ngày",
    endsIn: "Kết thúc sau",
    startsIn: "Bắt đầu sau",
    until: "Đến {time}",
    from: "Từ {time}",
    notYet: "Giá giảm có hiệu lực khi chương trình bắt đầu.",
    more: "Và {count} hạng ghế khác được giảm khi bạn tìm chuyến.",
    searchHint: "Chọn ga đi, ga đến và ngày để xem các chuyến đang mở bán.",
    search: "Tìm chuyến tàu",
  },
  featured: {
    title: "Vé đang mở bán",
    subtitle: "Vé lẻ số lượng có hạn, số chỗ cập nhật theo thời gian thực",
    remaining: "Còn lại",
    book: "Đặt vé",
    endsAt: "Kết thúc {date}",
    emptyTitle: "Chưa có vé lẻ để hiển thị ở đây",
    emptyDescription: "Xem danh sách vé đang mở bán hoặc tìm theo tuyến ở trên",
    viewList: "Xem danh sách vé",
  },
  steps: {
    title: "Đặt vé trong 4 bước",
    search: { title: "Tìm chuyến", desc: "Chọn ga đi, ga đến và ngày khởi hành, so sánh giá vé theo ngày" },
    choose: {
      title: "Chọn hạng chỗ và hành khách",
      desc: "Xem số chỗ còn lại theo từng hạng ghế, nhập thông tin người đi tàu",
    },
    pay: { title: "Thanh toán", desc: "VNPay, MoMo, thẻ hoặc tiền mặt, xác nhận ngay trên trang" },
    receive: { title: "Nhận vé", desc: "Đơn tự cập nhật trạng thái và phát hành mã vé cho bạn" },
  },
};

export default home;
