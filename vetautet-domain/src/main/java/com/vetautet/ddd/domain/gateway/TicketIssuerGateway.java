package com.vetautet.ddd.domain.gateway;

/** Outbound port to the ticket issuing system - the saga's SHIPPING step. */
public interface TicketIssuerGateway {

    /**
     * Issue tickets. Must be idempotent on {@code orderNumber} - re-issuing would put two valid
     * codes for one seat in circulation.
     */
    IssueResult issue(String orderNumber, String deliveryMethod, String recipientContact);

    /** Compensating action of the SHIPPING step. */
    boolean revoke(String orderNumber, String trackingCode);

    record IssueResult(boolean success, String trackingCode, String failureReason) {

        public static IssueResult ok(String trackingCode) {
            return new IssueResult(true, trackingCode, null);
        }

        public static IssueResult failed(String reason) {
            return new IssueResult(false, null, reason);
        }
    }
}
