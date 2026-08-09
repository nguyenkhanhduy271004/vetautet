package com.vetautet.ddd.infrastructure.cache.redis;

/**
 * Every Redis key in one place.
 *
 * <p>The {@code {...}} braces around the ticket id are a Redis Cluster hash tag: only the braced
 * part is hashed to a slot, so a ticket's stock and quota keys always land on the same node. A Lua
 * script touching both would otherwise be rejected the moment this runs on a cluster.
 */
public final class RedisKeys {

    /** Remaining stock - the authoritative counter on the hot path. */
    private static final String STOCK_ITEM = "ticket:stock:item:{%d}";

    /** Tickets a user has already taken of this class - enforces the per-user cap. */
    private static final String BUYER_QUOTA = "ticket:buyer:{%d}:%d";

    /** Marks a reservation as rolled back, so compensation happens only once. */
    private static final String RESERVE_ROLLBACK = "ticket:rollback:{%d}:%s";

    private static final String ORDER_IDEMPOTENCY = "order:idem:%d:%s";

    /** Order number cached for a client that retries with the same idempotency key. */
    private static final String ORDER_RESULT = "order:result:%d:%s";

    public static final String TICKET_DETAIL_PREFIX = "PRO_TICKET:ITEM:";
    public static final String TICKET_LOAD_LOCK_PREFIX = "PRO_LOCK_KEY_ITEM";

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

    public static String orderIdempotency(Long userId, String idempotencyKey) {
        return String.format(ORDER_IDEMPOTENCY, userId, idempotencyKey);
    }

    public static String orderResult(Long userId, String idempotencyKey) {
        return String.format(ORDER_RESULT, userId, idempotencyKey);
    }
}
