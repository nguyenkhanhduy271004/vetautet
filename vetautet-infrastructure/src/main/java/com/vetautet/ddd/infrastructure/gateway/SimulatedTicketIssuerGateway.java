package com.vetautet.ddd.infrastructure.gateway;

import com.vetautet.ddd.domain.gateway.TicketIssuerGateway;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Stand-in ticket issuing system. To use the real one, add its {@link TicketIssuerGateway} bean
 * and set {@code vetautet.shipping.issuer} to something other than {@code simulated}.
 */
@Component
@ConditionalOnProperty(name = "vetautet.shipping.issuer", havingValue = "simulated", matchIfMissing = true)
@Slf4j
public class SimulatedTicketIssuerGateway implements TicketIssuerGateway {

    private final Map<String, String> issuedByOrderNumber = new ConcurrentHashMap<>();

    @Override
    public IssueResult issue(String orderNumber, String deliveryMethod, String recipientContact) {
        // Idempotent, as the real system must be - re-issuing would put two valid codes for one
        // seat in circulation.
        String trackingCode = issuedByOrderNumber.computeIfAbsent(
                orderNumber, key -> "ETK-" + key.substring(Math.max(0, key.length() - 12)));

        log.info("Issued ticket for order {} via {} to {} - tracking {}",
                orderNumber, deliveryMethod, recipientContact, trackingCode);
        return IssueResult.ok(trackingCode);
    }

    @Override
    public boolean revoke(String orderNumber, String trackingCode) {
        issuedByOrderNumber.remove(orderNumber);
        log.info("Revoked ticket {} for order {}", trackingCode, orderNumber);
        return true;
    }
}
