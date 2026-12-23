package com.vetautet.ddd.domain.port;

/** Short-lived latch + remembered result per (user, idempotency key) for place-order requests. */
public interface IdempotencyPort {

    /** @return true if this call owns the key now; false if another request holds it. */
    boolean tryAcquire(Long userId, String idempotencyKey);

    void rememberResult(Long userId, String idempotencyKey, String orderNumber);

    /** @return the order number of an earlier, completed request with the same key, or null. */
    String recallResult(Long userId, String idempotencyKey);

    void release(Long userId, String idempotencyKey);
}
