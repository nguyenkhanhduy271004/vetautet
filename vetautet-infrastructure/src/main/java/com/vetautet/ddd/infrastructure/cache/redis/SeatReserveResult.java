package com.vetautet.ddd.infrastructure.cache.redis;

import java.util.List;

// Seat-level counterpart to StockReserveResult: same status codes, plus the real seat numbers
// assigned on success (empty otherwise).
public record SeatReserveResult(StockReserveResult status, List<String> seatNumbers) {

    public boolean isSuccess() {
        return status.isSuccess();
    }
}
