// Vietnamese strings for the "checkout" namespace (source of truth: en/checkout.ts must have the same keys).
const checkout = {
  steps: {
    created: "Tạo đơn",
    payment: "Thanh toán",
    inventory: "Giữ chỗ",
    shipping: "Phát hành vé",
    completed: "Hoàn tất"
  },
  payNotAccepted: "Thanh toán chưa được chấp nhận",
  paySent: "Đã gửi yêu cầu thanh toán",
  payFailed: "Bạn chưa thanh toán xong. Chỗ vẫn đang được giữ, hãy thử lại hoặc chọn cách khác.",
  payRefunded: "Tiền đến khi đơn đã hết hạn giữ chỗ. Chúng tôi sẽ hoàn lại toàn bộ về tài khoản bạn đã dùng.",
  banner: {
    successTitle: "Đặt vé & thanh toán thành công!",
    successBodyPrefix: "Đơn hàng",
    successBodySuffix: "đã hoàn tất xử lý. Chúc bạn có chuyến đi an toàn!",
    viewMyOrders: "Xem đơn hàng của tôi",
    failedTitle: "Đơn hàng không thành công ({status})",
    failedBodyPrefix: "Đơn hàng",
    failedBodySuffix: "đã ở trạng thái {status}. Vui lòng kiểm tra lại hoặc đặt chuyến mới.",
    awaitingTitle: "Chờ thanh toán đơn hàng",
    awaitingBody: "Vui lòng chọn phương thức và hoàn tất thanh toán để hệ thống giữ chỗ và phát hành vé cho đơn",
    holdRemaining: "Giữ chỗ còn",
    processingTitle: "Hệ thống đang xử lý đơn hàng…",
    processingBody: "Tự động cập nhật trạng thái mỗi {seconds} giây cho đến khi hoàn tất."
  },
  progress: {
    order: "Đơn hàng",
    subtitle: "Tiến trình xử lý đơn hàng & phát hành vé",
    polling: "Đang tự động kiểm tra trạng thái mỗi {seconds} giây..."
  },
  passengers: {
    title: "Chi tiết hành khách & vé ({count})",
    passenger: "Hành khách",
    seat: "Chỗ ngồi",
    route: "Tuyến ga",
    departure: "Khởi hành",
    price: "Giá vé"
  },
  info: {
    title: "Thông tin giao dịch & vận chuyển",
    orderDate: "Ngày đặt đơn",
    quantity: "Số lượng vé",
    ticketCount: "{count} vé",
    paymentStatus: "Trạng thái thanh toán",
    paymentMethod: "Phương thức thanh toán",
    shippingStatus: "Trạng thái phát hành / giao",
    trackingCode: "Mã vận đơn / Tracking",
    trackingCodeColon: "Mã vận đơn / Tracking:",
    saga: "Bước / trạng thái Saga"
  },
  pay: {
    title: "Thanh toán đơn hàng",
    total: "Tổng thanh toán",
    chooseMethod: "Chọn phương thức thanh toán",
    paying: "Đang xử lý thanh toán…",
    payNow: "Thanh toán ngay",
    orderStatus: "Trạng thái đơn",
    payment: "Thanh toán",
    backToOrders: "Về danh sách đơn hàng",
    secured: "Giao dịch được bảo vệ & đồng bộ trực tiếp"
  },
  payment: {
    unavailable: "Tạm chưa hỗ trợ",
    methods: {
      VNPAY: {
        label: "VNPay QR / ATM",
        description: "Quét mã QR hoặc thẻ nội địa"
      },
      MOMO: {
        label: "Ví MoMo",
        description: "Thanh toán nhanh qua ví điện tử"
      },
      CREDIT_CARD: {
        label: "Thẻ tín dụng / Ghi nợ",
        description: "Visa, Mastercard, JCB"
      },
      CASH: {
        label: "Tiền mặt",
        description: "Thanh toán tại quầy / khi nhận vé"
      }
    },
    delivery: {
      E_TICKET: {
        label: "Vé điện tử (E-Ticket)",
        description: "Nhận mã vé trực tuyến ngay sau khi hoàn tất"
      },
      POSTAL: {
        label: "Chuyển phát vé giấy",
        description: "Giao vé tận nơi qua đơn vị vận chuyển"
      }
    }
  }
};

export default checkout;
