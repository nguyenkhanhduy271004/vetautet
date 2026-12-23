package com.vetautet.ddd.domain.port;

import java.util.function.Supplier;

/** Cluster-wide mutual exclusion keyed by name. */
public interface DistributedLockPort {

    /**
     * Runs {@code whenAcquired} while holding the lock, or {@code whenBusy} if it could not be
     * taken within {@code waitSeconds}. The lock auto-expires after {@code leaseSeconds}.
     */
    <T> T runExclusive(String key, long waitSeconds, long leaseSeconds, Supplier<T> whenAcquired, Supplier<T> whenBusy);
}
