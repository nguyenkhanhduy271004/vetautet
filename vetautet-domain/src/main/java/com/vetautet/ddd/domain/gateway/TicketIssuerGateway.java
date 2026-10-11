package com.vetautet.ddd.domain.gateway;

public interface TicketIssuerGateway {

    /** Must be idempotent on {@code orderNumber}, or one seat ends up with two valid codes. */
    IssueResult issue(String orderNumber, String deliveryMethod, String recipientContact);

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
