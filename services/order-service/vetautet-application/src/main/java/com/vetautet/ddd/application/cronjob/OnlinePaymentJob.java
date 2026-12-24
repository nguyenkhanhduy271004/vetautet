package com.vetautet.ddd.application.cronjob;

import com.vetautet.ddd.application.service.payment.OnlinePaymentService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class OnlinePaymentJob {

    private final OnlinePaymentService onlinePaymentService;

    public OnlinePaymentJob(OnlinePaymentService onlinePaymentService) {
        this.onlinePaymentService = onlinePaymentService;
    }

    @Scheduled(fixedDelayString = "${vetautet.payment.reconcile-interval-ms:30000}")
    public void reconcilePendingPayments() {
        onlinePaymentService.reconcilePending();
    }

    @Scheduled(fixedDelayString = "${vetautet.payment.reconcile-interval-ms:30000}")
    public void refundUnusablePayments() {
        onlinePaymentService.refundDue();
    }
}
