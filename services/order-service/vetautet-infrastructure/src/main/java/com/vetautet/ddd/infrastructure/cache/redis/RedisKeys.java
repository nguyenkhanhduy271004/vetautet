package com.vetautet.ddd.infrastructure.cache.redis;

// {...} is a Redis Cluster hash tag: keeps a ticket's keys on one slot so the multi-key Lua scripts work on a cluster.
public final class RedisKeys {

    private static final String STOCK_ITEM = "ticket:stock:item:{%d}";

    private static final String BUYER_QUOTA = "ticket:buyer:{%d}:%d";

    private static final String RESERVE_ROLLBACK = "ticket:rollback:{%d}:%s";

    private static final String SEAT_SET = "ticket:seats:available:{%d}";

    // Redis deletes a set with its last member, so "sold out" and "never loaded" need this to be told apart.
    private static final String SEATS_WARMED = "ticket:seats:warmed:{%d}";

    private static final String RESERVATION_HOLDS = "ticket:holds:{%d}";

    private static final String SEAT_RESERVE_ROLLBACK = "ticket:seats:rollback:{%d}:%s";

    private static final String ORDER_IDEMPOTENCY = "order:idem:%d:%s";

    private static final String ORDER_RESULT = "order:result:%d:%s";

    public static final String ORDER_PAYMENT_EXPIRY = "order:expire";

    private static final String ORDER_PAYMENT_CONTEXT = "order:ctx:%s";

    private RedisKeys() {
    }

    public static String stockItem(Long ticketItemId) {
        return String.format(STOCK_ITEM, ticketItemId);
    }

    public static String buyerQuota(Long ticketItemId, Long userId) {
        return String.format(BUYER_QUOTA, ticketItemId, userId);
    }

    public static String reserveRollback(Long ticketItemId, String orderNumber) {
        return String.format(RESERVE_ROLLBACK, ticketItemId, orderNumber);
    }

    public static String seatSet(Long ticketItemId) {
        return String.format(SEAT_SET, ticketItemId);
    }

    public static String seatsWarmed(Long ticketItemId) {
        return String.format(SEATS_WARMED, ticketItemId);
    }

    public static String reservationHolds(Long ticketItemId) {
        return String.format(RESERVATION_HOLDS, ticketItemId);
    }

    public static String seatReserveRollback(Long ticketItemId, String orderNumber) {
        return String.format(SEAT_RESERVE_ROLLBACK, ticketItemId, orderNumber);
    }

    public static String orderIdempotency(Long userId, String idempotencyKey) {
        return String.format(ORDER_IDEMPOTENCY, userId, idempotencyKey);
    }

    public static String orderResult(Long userId, String idempotencyKey) {
        return String.format(ORDER_RESULT, userId, idempotencyKey);
    }

    public static String orderPaymentContext(String orderNumber) {
        return String.format(ORDER_PAYMENT_CONTEXT, orderNumber);
    }
}
