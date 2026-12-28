package com.vetautet.ddd.application.service.payment;

import com.vetautet.ddd.application.service.order.OrderContextStore;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter;
import com.vetautet.ddd.application.service.order.OrderTransactionalWriter.PaidAttemptOutcome;
import com.vetautet.ddd.application.service.payment.PaymentCallbackResult.Code;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.CheckoutInfo;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.PaymentReport;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.PaymentState;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderException;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderNotCalledException;
import com.vetautet.ddd.domain.gateway.PaymentGateway;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.vetautet.ddd.domain.model.entity.TicketOrder;
import com.vetautet.ddd.domain.port.PendingPaymentPort;
import com.vetautet.ddd.domain.repository.PaymentAttemptRepository;
import com.vetautet.ddd.domain.service.OrderDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Money invariant: a payment is accepted once, for the right amount, and only on a verified report. */
@ExtendWith(MockitoExtension.class)
class OnlinePaymentServiceTest {

    private static final String ORDER = "ORD202702000001000001";
    private static final String REF = ORDER + "-ABC";
    private static final CheckoutInfo INFO = new CheckoutInfo("127.0.0.1", "vi", "https://api.test");

    @Mock OnlinePaymentProvider provider;
    @Mock PaymentAttemptRepository attempts;
    @Mock OrderDomainService orderDomainService;
    @Mock OrderTransactionalWriter writer;
    @Mock PendingPaymentPort pendingPayments;
    @Mock PaymentGateway paymentGateway;

    private OnlinePaymentService service;
    private final TicketOrder order = new TicketOrder()
            .setOrderNumber(ORDER).setUserId(7L).setQuantity(1).setTotalAmount(new BigDecimal("500000.00"));
    private final PaymentAttempt attempt = new PaymentAttempt()
            .setTxnRef(REF).setOrderNumber(ORDER).setProvider("momo").setPaymentMethod("MOMO")
            .setAmount(new BigDecimal("500000.00")).setReturnUrl("https://shop.test/checkout")
            .setExpiresAt(LocalDateTime.now().plusMinutes(10));

    @BeforeEach
    void setUp() {
        service = new OnlinePaymentService(List.of(provider), attempts, orderDomainService, writer,
                new OrderContextStore(pendingPayments), paymentGateway);
        lenient().when(provider.name()).thenReturn("momo");
        lenient().when(provider.methods()).thenReturn(Set.of("MOMO"));
        lenient().when(provider.isEnabled()).thenReturn(true);
        lenient().when(attempts.findByTxnRef(REF)).thenReturn(attempt);
        lenient().when(orderDomainService.findByOrderNumber(ORDER)).thenReturn(order);
    }

    @Test
    void handlesOnlyMethodsWhoseProviderHasKeys() {
        assertThat(service.handles("MOMO")).isTrue();
        assertThat(service.handles("CASH")).isFalse();
        when(provider.isEnabled()).thenReturn(false);
        assertThat(service.handles("MOMO")).isFalse();
    }

    @Test
    void storesTheAttemptBeforeCallingTheProvider() {
        when(provider.createPaymentUrl(any(), eq(INFO))).thenReturn("https://pay.test");

        assertThat(service.start(order, null, "MOMO", LocalDateTime.now().plusMinutes(15), INFO, "x")).isEqualTo("https://pay.test");

        InOrder sequence = inOrder(attempts, provider);
        sequence.verify(attempts).insert(argThat(a -> a.getTxnRef().startsWith(ORDER + "-") && a.getTxnRef().length() <= 64));
        sequence.verify(provider).createPaymentUrl(any(), any());
    }

    @Test
    void closesTheAttemptWhenTheProviderRefusesToOpenAPage() {
        when(provider.createPaymentUrl(any(), any())).thenThrow(new ProviderException("no"));

        assertThatThrownBy(() -> service.start(order, null, "MOMO", LocalDateTime.now(), INFO, "x")).isInstanceOf(ProviderException.class);
        verify(attempts).markFailed(anyString(), eq("CREATE_FAILED"));
    }

    @Test
    void aVerifiedPaymentStartsTheSagaWithTheMethodActuallyUsed() {
        givenCallback(500_000, PaymentState.PAID);
        when(writer.recordPaidAttempt(any(), any(), any(), any())).thenReturn(PaidAttemptOutcome.SAGA_STARTED);

        PaymentCallbackResult result = service.handleCallback("momo", Map.of());

        assertThat(result).isEqualTo(new PaymentCallbackResult(Code.RECORDED, ORDER, true, "https://shop.test/checkout"));
        verify(writer).recordPaidAttempt(eq(attempt), eq("T1"), argThat(c -> "MOMO".equals(c.getPaymentMethod())), isNull());
        verify(pendingPayments).remove(ORDER);
    }

    @Test
    void aRepeatedCallbackIsReportedAsAlreadyRecorded() {
        givenCallback(500_000, PaymentState.PAID);
        when(writer.recordPaidAttempt(any(), any(), any(), any())).thenReturn(PaidAttemptOutcome.ALREADY_RECORDED);

        assertThat(service.handleCallback("momo", Map.of()).code()).isEqualTo(Code.ALREADY_RECORDED);
        verify(pendingPayments, never()).remove(any());
    }

    @Test
    void neverAcceptsAWrongSignatureAmountOrReference() {
        when(provider.readCallback(any())).thenReturn(Optional.empty());
        assertThat(service.handleCallback("momo", Map.of()).code()).isEqualTo(Code.INVALID_SIGNATURE);

        givenCallback(1_000, PaymentState.PAID);
        PaymentCallbackResult underpaid = service.handleCallback("momo", Map.of());
        assertThat(underpaid.code()).isEqualTo(Code.INVALID_AMOUNT);
        assertThat(underpaid.paid()).isFalse();

        when(attempts.findByTxnRef(REF)).thenReturn(null);
        assertThat(service.handleCallback("momo", Map.of()).code()).isEqualTo(Code.NOT_FOUND);

        verify(writer, never()).recordPaidAttempt(any(), any(), any(), any());
    }

    @Test
    void aFailedPaymentLeavesTheOrderPayable() {
        givenCallback(500_000, PaymentState.FAILED);
        when(attempts.markFailed(REF, "C")).thenReturn(true);

        assertThat(service.handleCallback("momo", Map.of()).paid()).isFalse();
        verify(writer, never()).recordPaidAttempt(any(), any(), any(), any());
        verify(pendingPayments, never()).remove(any());
    }

    @Test
    void asksTheProviderBeforeAnOrderExpires() {
        when(attempts.findPending(ORDER)).thenReturn(List.of(attempt));
        when(provider.query(attempt)).thenReturn(new PaymentReport(REF, 500_000, PaymentState.PAID, "T1", "C"));
        when(writer.recordPaidAttempt(any(), any(), any(), any())).thenReturn(PaidAttemptOutcome.SAGA_STARTED);
        assertThat(service.wasPaidMeanwhile(ORDER)).isTrue();

        when(provider.query(attempt)).thenThrow(new ProviderException("down"));
        assertThat(service.wasPaidMeanwhile(ORDER)).isFalse();
    }

    @Test
    void neverCallsAnAttemptUnpaidWhileTheProviderGivesNoAnswer() {
        when(attempts.findIdle(any(), any(), anyInt())).thenReturn(List.of(attempt));
        when(provider.query(attempt)).thenThrow(new ProviderException("99 Unexpected error"));

        attempt.setExpiresAt(LocalDateTime.now().minusHours(3));
        service.reconcilePending();
        verify(attempts, never()).markFailed(any(), any());

        attempt.setExpiresAt(LocalDateTime.now().minusHours(25));
        service.reconcilePending();
        verify(attempts).markFailed(REF, "NO_ANSWER");
    }

    @Test
    void neverGivesUpOnAnAttemptTheProviderWasNotAskedAbout() {
        attempt.setExpiresAt(LocalDateTime.now().minusDays(3));
        when(attempts.findIdle(any(), any(), anyInt())).thenReturn(List.of(attempt));
        when(provider.query(attempt)).thenThrow(new ProviderNotCalledException("breaker open", null));

        service.reconcilePending();
        verify(attempts, never()).markFailed(any(), any());
    }

    @Test
    void closesAnAttemptTheProviderStillReportsAsUnpaid() {
        attempt.setExpiresAt(LocalDateTime.now().minusHours(3));
        when(attempts.findIdle(any(), any(), anyInt())).thenReturn(List.of(attempt));
        when(provider.query(attempt)).thenReturn(new PaymentReport(REF, 0, PaymentState.PENDING, null, "C"));

        service.reconcilePending();
        verify(attempts).markFailed(REF, "NOT_PAID");
    }

    @Test
    void keepsRetryingARefundUntilTheProviderAcceptsIt() {
        when(attempts.findIdle(any(), any(), anyInt())).thenReturn(List.of(attempt));
        when(paymentGateway.refund(REF, attempt.getAmount(), "UNUSED-" + REF)).thenReturn(PaymentGateway.RefundResult.failed("down"));

        service.refundDue();

        verify(attempts).touch(REF);
        verify(attempts, never()).markRefunded(any());
    }

    private void givenCallback(long amount, PaymentState state) {
        when(provider.readCallback(any())).thenReturn(Optional.of(new PaymentReport(REF, amount, state, "T1", "C")));
    }
}
