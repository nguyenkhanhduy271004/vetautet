// Vietnamese strings for the "orders" namespace (source of truth: en/orders.ts must have the same keys).
const orders = {
  title: "Đơn đặt vé của tôi",
  subtitle: "Theo dõi trạng thái thanh toán, giữ chỗ và lịch sử đặt vé trong 3 tháng gần đây.",
  bookNew: "Đặt vé chuyến mới",
  tabs: {
    all: "Tất cả đơn",
    pending: "Chờ thanh toán / Đang xử lý",
    completed: "Đã hoàn tất",
    failed: "Đã hủy / Hết hạn"
  },
  emptyTitle: "Chưa có đơn hàng nào trong mục này",
  emptyDescription: "Các vé tàu bạn đặt sẽ hiển thị tại đây để bạn theo dõi và thanh toán.",
  findTrains: "Tìm chuyến tàu ngay",
  ticketCount: "{count} vé",
  total: "Tổng tiền",
  pay: "Thanh toán",
  details: "Chi tiết",
  status: {
    CREATED: "Chờ thanh toán",
    PAYMENT_PROCESSING: "Đang xử lý thanh toán",
    PAID: "Đã thanh toán",
    INVENTORY_CONFIRMED: "Đã giữ chỗ",
    SHIPPING_ARRANGED: "Đang phát hành vé",
    COMPLETED: "Hoàn tất",
    CANCELLED: "Đã hủy",
    CANCELED: "Đã hủy",
    FAILED: "Thất bại",
    EXPIRED: "Hết hạn",
    PENDING: "Đang chờ",
    PROCESSING: "Đang xử lý",
    CAPTURED: "Đã thanh toán",
    REFUNDED: "Đã hoàn tiền",
    ARRANGED: "Đã sắp xếp",
    SHIPPED: "Đang giao",
    DELIVERED: "Đã giao",
    SUCCESS: "Thành công"
  }
};

export default orders;
