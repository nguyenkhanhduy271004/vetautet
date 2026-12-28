package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.domain.gateway.PaymentGateway;
import com.vetautet.ddd.domain.model.entity.PaymentRefund;
import com.vetautet.ddd.domain.model.entity.SeatRelease;
import com.vetautet.ddd.domain.port.StockReservationPort;
import com.vetautet.ddd.domain.repository.PaymentRefundRepository;
import com.vetautet.ddd.domain.repository.SeatReleaseRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/** Finishes what TicketChangeWriter decided: the seats go back to Redis and the money to the customer. */
@Component
@Slf4j
public class TicketChangeJob {

    private static final int BATCH = 50;

    private final SeatReleaseRepository seatReleases;
    private final StockReservationPort stockReservation;
    private final PaymentRefundRepository refunds;
    private final PaymentGateway paymentGateway;

    public TicketChangeJob(SeatReleaseRepository seatReleases, StockReservationPort stockReservation,
                           PaymentRefundRepository refunds, PaymentGateway paymentGateway) {
        this.seatReleases = seatReleases;
        this.stockReservation = stockReservation;
        this.refunds = refunds;
        this.paymentGateway = paymentGateway;
    }

    /** Redis remembers the release key, so a repeat after a crash gives nothing back twice. */
    @Scheduled(fixedDelayString = "${vetautet.ticket-change.release-interval-ms:3000}")
    public void releaseSeats() {
        for (SeatRelease release : seatReleases.find(BATCH)) {
            stockReservation.releaseSeats(release.getTicketItemId(), release.getUserId(),
                    List.of(release.getSeatNumbers().split(",")), release.getReleaseKey());
            seatReleases.delete(release.getReleaseKey());
        }
    }

    @Scheduled(fixedDelayString = "${vetautet.ticket-change.refund-interval-ms:10000}")
    public void sendRefunds() {
        for (PaymentRefund refund : refunds.claimDue(BATCH)) {
            PaymentGateway.RefundResult result = paymentGateway.refund(refund.getTxnRef(), refund.getAmount(), refund.getRefundKey());
            if (result.success()) {
                refunds.markDone(refund.getRefundKey());
                log.info("Refund {} sent - {} VND of {}", refund.getRefundKey(), refund.getAmount(), refund.getTxnRef());
            } else {
                log.error("Refund {} failed, will retry - {}", refund.getRefundKey(), result.failureReason());
            }
        }
    }
}
