package com.vetautet.ddd.domain.port;

import java.time.Duration;
import java.util.List;

/** Payment deadlines of CREATED orders and the context needed to start their payment saga. */
public interface PendingPaymentPort {

    void scheduleExpiry(String orderNumber, long expireAtEpochMillis);

    List<String> pollExpired(long nowEpochMillis, int limit);

    void remove(String orderNumber);

    void saveContext(String orderNumber, String contextJson, Duration ttl);

    String loadContext(String orderNumber);

    void deleteContext(String orderNumber);
}
