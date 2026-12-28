package com.vetautet.ddd.application.model.order;

import java.math.BigDecimal;

/** What moving tickets to another train costs, or why it is not possible. */
public record ExchangeQuote(boolean accepted, String failureCode, BigDecimal fee, BigDecimal difference) {

    public static ExchangeQuote rejected(String failureCode) {
        return new ExchangeQuote(false, failureCode, null, null);
    }

    public BigDecimal total() {
        return fee.add(difference);
    }
}
