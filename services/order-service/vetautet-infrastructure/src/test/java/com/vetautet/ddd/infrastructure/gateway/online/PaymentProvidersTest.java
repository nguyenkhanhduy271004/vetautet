package com.vetautet.ddd.infrastructure.gateway.online;

import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.CheckoutInfo;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.PaymentReport;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.PaymentState;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import com.alibaba.fastjson.JSONObject;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PaymentProvidersTest {

    private final VnpayPaymentProvider vnpay = new VnpayPaymentProvider(null, "https://pay.test", "https://api.test", "TESTCODE", "SECRET");
    private final MomoPaymentProvider momo = new MomoPaymentProvider(null, "https://momo.test", "MOMO", "ACCESS", "SECRET", "payWithMethod");
    private final PaymentAttempt attempt = new PaymentAttempt()
            .setTxnRef("ORD1-A").setOrderNumber("ORD1").setPaymentMethod("CREDIT_CARD").setAmount(new BigDecimal("500000.00"))
            .setCreatedAt(LocalDateTime.of(2027, 1, 2, 3, 4, 5)).setExpiresAt(LocalDateTime.of(2027, 1, 2, 3, 19, 5));

    @Test
    void theVnpayPageUrlCarriesASignatureThatVerifies() {
        String url = vnpay.createPaymentUrl(attempt, new CheckoutInfo("1.2.3.4", "vi", "http://localhost:3000"));

        Map<String, String> params = parse(URI.create(url).getRawQuery());
        assertThat(params).containsEntry("vnp_Amount", "50000000").containsEntry("vnp_BankCode", "INTCARD")
                .containsEntry("vnp_ReturnUrl", "http://localhost:3000/payments/vnpay/return")
                .containsEntry("vnp_OrderInfo", "Thanh toan ve tau ORD1");
        // Callbacks are signed with the same scheme, so our own URL must pass the callback check.
        params.put("vnp_ResponseCode", "00");
        assertThat(vnpay.readCallback(params)).isEmpty();
        assertThat(vnpay.readCallback(signVnpay(params))).get()
                .extracting(PaymentReport::amount, PaymentReport::state).containsExactly(500_000L, PaymentState.PAID);
    }

    @Test
    void aVnpayPaymentIsPaidOnlyWhenBothCodesSaySo() {
        Map<String, String> params = new HashMap<>(Map.of("vnp_TmnCode", "TESTCODE", "vnp_Amount", "50000000",
                "vnp_TxnRef", "ORD1-A", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "02"));
        assertThat(vnpay.readCallback(signVnpay(params)).orElseThrow().state()).isEqualTo(PaymentState.FAILED);
        params.put("vnp_ResponseCode", "24");
        assertThat(vnpay.readCallback(signVnpay(params)).orElseThrow().code()).isEqualTo("24");
    }

    @Test
    void readsAMomoCallbackAndRejectsAnyChange() {
        Map<String, String> params = new HashMap<>(Map.of("partnerCode", "MOMO", "orderId", "ORD1-A", "requestId", "ORD1-A",
                "amount", "500000", "orderInfo", "Thanh toan", "orderType", "momo_wallet", "transId", "99", "resultCode", "0",
                "message", "Thành công.", "payType", "napas"));
        params.put("responseTime", "1");
        params.put("extraData", "");
        params.put("signature", Hmac.hex("HmacSHA256", "SECRET", "accessKey=ACCESS&amount=500000&extraData=&message=Thành công."
                + "&orderId=ORD1-A&orderInfo=Thanh toan&orderType=momo_wallet&partnerCode=MOMO&payType=napas&requestId=ORD1-A"
                + "&responseTime=1&resultCode=0&transId=99"));

        assertThat(momo.readCallback(params)).contains(new PaymentReport("ORD1-A", 500_000, PaymentState.PAID, "99", "0"));
        params.put("amount", "1000");
        assertThat(momo.readCallback(params)).isEmpty();
    }

    @Test
    void vnpayIsToldWhetherARefundIsPartial() {
        JsonHttpClient http = mock(JsonHttpClient.class);
        when(http.post(any(), any(), any(), any())).thenReturn(new JSONObject(Map.of("vnp_ResponseCode", "00")));
        VnpayPaymentProvider provider = new VnpayPaymentProvider(http, "https://pay.test", "https://api.test", "TESTCODE", "SECRET");

        assertThat(provider.refund(attempt, new BigDecimal("450000"), BigDecimal.ZERO, true).success()).isTrue();
        assertThat(provider.refund(attempt, new BigDecimal("500000"), BigDecimal.ZERO, true).success()).isTrue();

        ArgumentCaptor<Map<String, Object>> bodies = ArgumentCaptor.captor();
        verify(http, times(2)).post(any(), any(), bodies.capture(), any());
        assertThat(bodies.getAllValues().get(0)).containsEntry("vnp_TransactionType", "03").containsEntry("vnp_Amount", "45000000");
        assertThat(bodies.getAllValues().get(1)).containsEntry("vnp_TransactionType", "02").containsEntry("vnp_Amount", "50000000");
    }

    @Test
    void momoRefundsTheAgreedAmount() {
        JsonHttpClient http = mock(JsonHttpClient.class);
        when(http.post(any(), any(), any(), any())).thenReturn(new JSONObject(Map.of("resultCode", 0)));
        attempt.setProviderTxnId("99");

        new MomoPaymentProvider(http, "https://momo.test", "MOMO", "ACCESS", "SECRET", "payWithMethod")
                .refund(attempt, new BigDecimal("450000"), BigDecimal.ZERO, true);

        ArgumentCaptor<Map<String, Object>> body = ArgumentCaptor.captor();
        verify(http).post(any(), eq("https://momo.test/refund"), body.capture(), any());
        assertThat(body.getValue()).containsEntry("amount", 450_000L);
    }

    @Test
    void aProviderWithoutKeysTrustsNothing() {
        VnpayPaymentProvider off = new VnpayPaymentProvider(null, "https://pay.test", "https://api.test", "", "");
        assertThat(off.isEnabled()).isFalse();
        assertThat(off.readCallback(Map.of("vnp_TmnCode", "", "vnp_SecureHash", ""))).isEmpty();
    }

    /** Written out independently of the provider: sorted, URL-encoded, HMAC-SHA512. */
    private static Map<String, String> signVnpay(Map<String, String> params) {
        Map<String, String> signed = new HashMap<>(params);
        signed.remove("vnp_SecureHash");
        String data = signed.keySet().stream().sorted()
                .map(k -> k + "=" + java.net.URLEncoder.encode(signed.get(k), StandardCharsets.US_ASCII))
                .reduce((a, b) -> a + "&" + b).orElseThrow();
        signed.put("vnp_SecureHash", Hmac.hex("HmacSHA512", "SECRET", data));
        return signed;
    }

    private static Map<String, String> parse(String query) {
        Map<String, String> params = new HashMap<>();
        for (String pair : query.split("&")) {
            String[] kv = pair.split("=", 2);
            params.put(kv[0], URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
        }
        return params;
    }
}
