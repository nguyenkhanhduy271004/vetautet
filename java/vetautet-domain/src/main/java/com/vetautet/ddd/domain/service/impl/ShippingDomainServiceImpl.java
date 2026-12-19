package com.vetautet.ddd.domain.service.impl;

import com.vetautet.ddd.domain.gateway.TicketIssuerGateway;
import com.vetautet.ddd.domain.model.entity.ShippingOrder;
import com.vetautet.ddd.domain.model.enums.ShippingStatus;
import com.vetautet.ddd.domain.repository.ShippingRepository;
import com.vetautet.ddd.domain.service.ShippingDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class ShippingDomainServiceImpl implements ShippingDomainService {

    private final ShippingRepository shippingRepository;
    private final TicketIssuerGateway ticketIssuerGateway;

    public ShippingDomainServiceImpl(ShippingRepository shippingRepository,
                                     TicketIssuerGateway ticketIssuerGateway) {
        this.shippingRepository = shippingRepository;
        this.ticketIssuerGateway = ticketIssuerGateway;
    }

    /** Not transactional, for the same reason as the payment step: it makes a network call. */
    @Override
    public ShippingOrder arrangeShipping(String orderNumber, Long userId, String deliveryMethod,
                                         String recipientName, String recipientContact) {
        log.debug("Arranging shipping for order {} - method {}", orderNumber, deliveryMethod);

        ShippingOrder existing = shippingRepository.findByOrderNumber(orderNumber);
        if (existing != null && existing.statusEnum() == ShippingStatus.ISSUED) {
            log.info("Order {} already issued (tracking {}) - skipping",
                    orderNumber, existing.getTrackingCode());
            return existing;
        }

        if (existing == null) {
            ShippingOrder pending = new ShippingOrder()
                    .setOrderNumber(orderNumber)
                    .setUserId(userId)
                    .setDeliveryMethod(deliveryMethod)
                    .setRecipientName(recipientName)
                    .setRecipientContact(recipientContact)
                    .withStatus(ShippingStatus.PENDING);

            if (shippingRepository.insertIfAbsent(pending) == 0) {
                existing = shippingRepository.findByOrderNumber(orderNumber);
                if (existing != null && existing.statusEnum() == ShippingStatus.ISSUED) {
                    log.info("Concurrent consumer already issued order {}", orderNumber);
                    return existing;
                }
            }
        }

        TicketIssuerGateway.IssueResult result =
                ticketIssuerGateway.issue(orderNumber, deliveryMethod, recipientContact);

        if (result.success()) {
            shippingRepository.markIssued(orderNumber, result.trackingCode());
            log.info("Issued tickets for order {} - tracking code {}", orderNumber, result.trackingCode());
        } else {
            log.warn("Ticket issuance failed for order {} - reason: {}", orderNumber, result.failureReason());
        }
        return shippingRepository.findByOrderNumber(orderNumber);
    }

    @Override
    public boolean cancelShipping(String orderNumber, String reason) {
        ShippingOrder shipping = shippingRepository.findByOrderNumber(orderNumber);

        if (shipping == null) {
            log.info("Order {} never had a delivery request - nothing to cancel", orderNumber);
            return true;
        }
        if (shipping.statusEnum() == ShippingStatus.CANCELLED) {
            log.info("Order {} shipping already cancelled - skipping", orderNumber);
            return true;
        }

        if (shipping.statusEnum() == ShippingStatus.ISSUED
                && !ticketIssuerGateway.revoke(orderNumber, shipping.getTrackingCode())) {
            log.error("Ticket revocation failed for order {} (tracking {}) - manual intervention required",
                    orderNumber, shipping.getTrackingCode());
            return false;
        }

        shippingRepository.markCancelled(orderNumber, reason);
        log.info("Cancelled ticket issuance for order {} - reason: {}", orderNumber, reason);
        return true;
    }

    @Override
    public ShippingOrder findByOrderNumber(String orderNumber) {
        return shippingRepository.findByOrderNumber(orderNumber);
    }
}
