package com.vetautet.ddd.infrastructure.gateway.online;

import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider;
import com.vetautet.ddd.domain.gateway.PaymentGateway.RefundResult;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

/** MoMo Payment Gateway v2. Signatures: HMAC-SHA256 over "key=value" pairs sorted by key, values not URL-encoded. */
@Component
public class MomoPaymentProvider implements OnlinePaymentProvider {

    private static final List<String> CALLBACK_FIELDS = List.of("amount", "extraData", "message", "orderId",
            "orderInfo", "orderType", "partnerCode", "payType", "requestId", "responseTime", "resultCode", "transId");
    /** Created, being processed, or authorised but not captured yet. */
    private static final Set<Integer> UNFINISHED = Set.of(1000, 7000, 7002, 9000);
    private static final Duration QUERY_TIMEOUT = Duration.ofSeconds(8);
    /** MoMo asks callers to wait at least 30 s before giving up on a payment or refund. */
    private static final Duration TIMEOUT = Duration.ofSeconds(30);

    private final JsonHttpClient http;
    private final String apiUrl;
    private final String partnerCode;
    private final String accessKey;
    private final String secretKey;
    private final String requestType;

    public MomoPaymentProvider(JsonHttpClient http,
                               @Value("${vetautet.payment.momo.api-url}") String apiUrl,
                               @Value("${vetautet.payment.momo.partner-code:}") String partnerCode,
                               @Value("${vetautet.payment.momo.access-key:}") String accessKey,
                               @Value("${vetautet.payment.momo.secret-key:}") String secretKey,
                               @Value("${vetautet.payment.momo.request-type}") String requestType) {
        this.http = http;
        this.apiUrl = apiUrl;
        this.partnerCode = partnerCode;
        this.accessKey = accessKey;
        this.secretKey = secretKey;
        this.requestType = requestType;
    }

    @Override
    public String name() {
        return "momo";
    }

    @Override
    public Set<String> methods() {
        return Set.of("MOMO");
    }

    @Override
    public boolean isEnabled() {
        return !partnerCode.isBlank() && !accessKey.isBlank() && !secretKey.isBlank();
    }

    @Override
    public String createPaymentUrl(PaymentAttempt attempt, CheckoutInfo info) {
        Map<String, Object> signed = new LinkedHashMap<>();
        signed.put("partnerCode", partnerCode);
        signed.put("requestId", attempt.getTxnRef());
        signed.put("amount", attempt.amountInVnd());
        signed.put("orderId", attempt.getTxnRef());
        signed.put("orderInfo", "Thanh toan ve tau " + attempt.getOrderNumber());
        signed.put("redirectUrl", info.callbackBaseUrl() + "/payments/momo/return");
        signed.put("ipnUrl", info.callbackBaseUrl() + "/payments/momo/ipn");
        signed.put("extraData", "");
        signed.put("requestType", requestType);

        // MoMo keeps its page open for 100 minutes, longer than we hold the seats: late money is refunded.
        JSONObject response = send("/create", signed, TIMEOUT,
                Map.of("lang", "en".equals(info.locale()) ? "en" : "vi"));
        String payUrl = response.getString("payUrl");
        if (response.getIntValue("resultCode") != 0 || payUrl == null) {
            throw new ProviderException("MoMo refused " + attempt.getTxnRef() + ": "
                    + response.getString("resultCode") + " " + response.getString("message"));
        }
        return payUrl;
    }

    @Override
    public Optional<PaymentReport> readCallback(Map<String, String> params) {
        Map<String, Object> signed = new LinkedHashMap<>();
        CALLBACK_FIELDS.forEach(field -> signed.put(field, params.getOrDefault(field, "")));
        if (!isEnabled() || !partnerCode.equals(params.get("partnerCode"))
                || !Hmac.matches(sign(signed), params.get("signature"))) {
            return Optional.empty();
        }
        return Optional.of(report(params.get("orderId"), Long.parseLong(params.get("amount")),
                Integer.parseInt(params.get("resultCode")), params.get("transId")));
    }

    @Override
    public PaymentReport query(PaymentAttempt attempt) {
        JSONObject response = queryTransaction(attempt);
        int code = response.getIntValue("resultCode");
        // Without an amount the answer is about the request, not the payment. 1005: expired or unknown.
        if (response.getString("amount") == null && code != 1005) {
            throw new ProviderException("MoMo query of " + attempt.getTxnRef() + " failed: " + code + " "
                    + response.getString("message"));
        }
        return report(attempt.getTxnRef(), response.getLongValue("amount"), code, response.getString("transId"));
    }

    @Override
    public RefundResult refund(PaymentAttempt attempt, BigDecimal amount, BigDecimal alreadyRefunded, boolean maybeSent) {
        // A retry must not refund twice: ask first what has already been given back.
        JSONArray refunds = queryTransaction(attempt).getJSONArray("refundTrans");
        long returned = 0;
        for (int i = 0; refunds != null && i < refunds.size(); i++) {
            if (refunds.getJSONObject(i).getIntValue("resultCode") == 0) {
                returned += refunds.getJSONObject(i).getLongValue("amount");
            }
        }
        if (returned >= alreadyRefunded.add(amount).longValueExact()) {
            return RefundResult.ok();
        }

        Map<String, Object> signed = new LinkedHashMap<>();
        String refundId = "RF-" + UUID.randomUUID();
        signed.put("partnerCode", partnerCode);
        signed.put("orderId", refundId);
        signed.put("requestId", refundId);
        signed.put("amount", amount.longValueExact());
        signed.put("transId", Long.parseLong(attempt.getProviderTxnId()));
        signed.put("description", "Hoan tien ve tau " + attempt.getOrderNumber());
        JSONObject response = send("/refund", signed, TIMEOUT, Map.of("lang", "vi"));
        int code = response.getIntValue("resultCode");
        return code == 0 ? RefundResult.ok()
                : RefundResult.failed("MOMO_" + code + " " + response.getString("message"));
    }

    private JSONObject queryTransaction(PaymentAttempt attempt) {
        Map<String, Object> signed = new LinkedHashMap<>();
        signed.put("partnerCode", partnerCode);
        signed.put("requestId", UUID.randomUUID().toString());
        signed.put("orderId", attempt.getTxnRef());
        JSONObject response = send("/query", signed, QUERY_TIMEOUT, Map.of("lang", "vi"));
        if (response.getString("resultCode") == null) {
            throw new ProviderException("MoMo query of " + attempt.getTxnRef() + " has no resultCode");
        }
        return response;
    }

    private PaymentReport report(String txnRef, long amount, int resultCode, String transId) {
        PaymentState state = resultCode == 0 ? PaymentState.PAID
                : UNFINISHED.contains(resultCode) ? PaymentState.PENDING : PaymentState.FAILED;
        return new PaymentReport(txnRef, amount, state, transId, String.valueOf(resultCode));
    }

    private JSONObject send(String path, Map<String, Object> signed, Duration timeout, Map<String, Object> unsigned) {
        Map<String, Object> body = new LinkedHashMap<>(signed);
        body.putAll(unsigned);
        body.put("signature", sign(signed));
        return http.post(name(), apiUrl + path, body, timeout);
    }

    private String sign(Map<String, Object> fields) {
        Map<String, Object> sorted = new TreeMap<>(fields);
        sorted.put("accessKey", accessKey);
        String data = sorted.entrySet().stream()
                .map(e -> e.getKey() + "=" + e.getValue())
                .collect(Collectors.joining("&"));
        return Hmac.hex("HmacSHA256", secretKey, data);
    }
}
