package com.vetautet.ddd.infrastructure.cache.redis;

/** Return code of the reserve-stock Lua script. */
public enum StockReserveResult {

    RESERVED(1),
    SOLD_OUT(0),
    USER_LIMIT_EXCEEDED(-1),
    /** Stock key missing - the warm-up job has not run for this ticket class. */
    STOCK_NOT_WARMED(-2);

    private final int code;

    StockReserveResult(int code) {
        this.code = code;
    }

    public int code() {
        return code;
    }

    public boolean isSuccess() {
        return this == RESERVED;
    }

    public static StockReserveResult fromCode(long code) {
        for (StockReserveResult result : values()) {
            if (result.code == code) {
                return result;
            }
        }
        throw new IllegalStateException("Unexpected reserve-stock script return code: " + code);
    }
}
