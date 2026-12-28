package com.vetautet.ddd.infrastructure.gateway.online;

import com.alibaba.fastjson.JSONObject;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider;
import com.vetautet.ddd.domain.gateway.PaymentGateway.RefundResult;
import com.vetautet.ddd.domain.model.entity.PaymentAttempt;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * VNPAY 2.1.0. The payment page and its callbacks sign the sorted, URL-encoded query string; the query and
 * refund API signs the values in a fixed order joined by "|". Both use HMAC-SHA512.
 */
@Component
public class VnpayPaymentProvider implements OnlinePaymentProvider {

    private static final String VERSION = "2.1.0";
    private static final String SUCCESS = "00";
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    /** The API wants a caller address; these calls come from this server, not from the customer. */
    private static final String SERVER_IP = "127.0.0.1";

    private final JsonHttpClient http;
    private final String payUrl;
    private final String apiUrl;
    private final String tmnCode;
    private final String hashSecret;

    public VnpayPaymentProvider(JsonHttpClient http,
                                @Value("${vetautet.payment.vnpay.pay-url}") String payUrl,
                                @Value("${vetautet.payment.vnpay.api-url}") String apiUrl,
                                @Value("${vetautet.payment.vnpay.tmn-code:}") String tmnCode,
                                @Value("${vetautet.payment.vnpay.hash-secret:}") String hashSecret) {
        this.http = http;
        this.payUrl = payUrl;
        this.apiUrl = apiUrl;
        this.tmnCode = tmnCode;
        this.hashSecret = hashSecret;
    }

    @Override
    public String name() {
        return "vnpay";
    }

    @Override
    public Set<String> methods() {
        return Set.of("VNPAY", "CREDIT_CARD");
    }

    @Override
    public boolean isEnabled() {
        return !tmnCode.isBlank() && !hashSecret.isBlank();
    }

    @Override
    public String createPaymentUrl(PaymentAttempt attempt, CheckoutInfo info) {
        Map<String, String> params = new TreeMap<>();
        params.put("vnp_Version", VERSION);
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", tmnCode);
        params.put("vnp_Amount", String.valueOf(attempt.amountInVnd() * 100));
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_TxnRef", attempt.getTxnRef());
        params.put("vnp_OrderInfo", "Thanh toan ve tau " + attempt.getOrderNumber());
        params.put("vnp_OrderType", "other");
        params.put("vnp_Locale", "en".equals(info.locale()) ? "en" : "vn");
        params.put("vnp_ReturnUrl", info.callbackBaseUrl() + "/payments/vnpay/return");
        params.put("vnp_IpAddr", info.clientIp());
        params.put("vnp_CreateDate", vietnamTime(attempt.getCreatedAt()));
        params.put("vnp_ExpireDate", vietnamTime(attempt.getExpiresAt()));
        if ("CREDIT_CARD".equals(attempt.getPaymentMethod())) {
            params.put("vnp_BankCode", "INTCARD");
        }
        String query = signedQuery(params);
        return payUrl + "?" + query + "&vnp_SecureHash=" + Hmac.hex("HmacSHA512", hashSecret, query);
    }

    @Override
    public Optional<PaymentReport> readCallback(Map<String, String> params) {
        Map<String, String> signed = new TreeMap<>(params);
        signed.keySet().removeIf(key -> !key.startsWith("vnp_")
                || key.equals("vnp_SecureHash") || key.equals("vnp_SecureHashType"));
        if (!isEnabled() || !tmnCode.equals(params.get("vnp_TmnCode"))
                || !Hmac.matches(Hmac.hex("HmacSHA512", hashSecret, signedQuery(signed)), params.get("vnp_SecureHash"))) {
            return Optional.empty();
        }
        String code = params.get("vnp_ResponseCode");
        // The return redirect may leave out vnp_TransactionStatus; the IPN always has it.
        String status = params.getOrDefault("vnp_TransactionStatus", code);
        PaymentState state = SUCCESS.equals(code) && SUCCESS.equals(status) ? PaymentState.PAID : PaymentState.FAILED;
        return Optional.of(new PaymentReport(params.get("vnp_TxnRef"), Long.parseLong(params.get("vnp_Amount")) / 100,
                state, params.get("vnp_TransactionNo"), SUCCESS.equals(code) ? status : code));
    }

    @Override
    public PaymentReport query(PaymentAttempt attempt) {
        Map<String, String> body = apiRequest("querydr");
        body.put("vnp_TxnRef", attempt.getTxnRef());
        body.put("vnp_TransactionDate", vietnamTime(attempt.getCreatedAt()));
        body.put("vnp_CreateDate", vietnamTime(LocalDateTime.now()));
        body.put("vnp_IpAddr", SERVER_IP);
        body.put("vnp_OrderInfo", "Truy van " + attempt.getTxnRef());
        JSONObject response = send(body);

        String code = response.getString("vnp_ResponseCode");
        if ("91".equals(code)) {
            // Unknown at VNPAY: the customer has not reached the payment step yet.
            return new PaymentReport(attempt.getTxnRef(), 0, PaymentState.PENDING, null, code);
        }
        if (!SUCCESS.equals(code)) {
            throw new ProviderException("VNPAY query of " + attempt.getTxnRef() + " failed: " + code + " "
                    + response.getString("vnp_Message"));
        }
        String status = response.getString("vnp_TransactionStatus");
        PaymentState state = SUCCESS.equals(status) ? PaymentState.PAID
                : "01".equals(status) ? PaymentState.PENDING : PaymentState.FAILED;
        return new PaymentReport(attempt.getTxnRef(), response.getLongValue("vnp_Amount") / 100, state,
                response.getString("vnp_TransactionNo"), status);
    }

    @Override
    public RefundResult refund(PaymentAttempt attempt, BigDecimal amount, BigDecimal alreadyRefunded, boolean maybeSent) {
        Map<String, String> body = apiRequest("refund");
        body.put("vnp_TransactionType",
                amount.compareTo(attempt.getAmount()) == 0 ? "02" : "03"); // full or partial
        body.put("vnp_TxnRef", attempt.getTxnRef());
        body.put("vnp_Amount", String.valueOf(amount.longValueExact() * 100));
        body.put("vnp_TransactionNo", attempt.getProviderTxnId() == null ? "" : attempt.getProviderTxnId());
        body.put("vnp_TransactionDate", vietnamTime(attempt.getCreatedAt()));
        body.put("vnp_CreateBy", "vetautet");
        body.put("vnp_CreateDate", vietnamTime(LocalDateTime.now()));
        body.put("vnp_IpAddr", SERVER_IP);
        body.put("vnp_OrderInfo", "Hoan tien ve tau " + attempt.getOrderNumber());
        JSONObject response = send(body);
        String code = response.getString("vnp_ResponseCode");
        // 94: VNPAY already has a refund request for this transaction - this one, or that of another ticket.
        return SUCCESS.equals(code) || "94".equals(code) && maybeSent ? RefundResult.ok()
                : RefundResult.failed("VNPAY_" + code + " " + response.getString("vnp_Message"));
    }

    private Map<String, String> apiRequest(String command) {
        Map<String, String> body = new LinkedHashMap<>();
        body.put("vnp_RequestId", UUID.randomUUID().toString().replace("-", ""));
        body.put("vnp_Version", VERSION);
        body.put("vnp_Command", command);
        body.put("vnp_TmnCode", tmnCode);
        return body;
    }

    /** The callers put the fields in exactly the order in which VNPAY signs them. */
    private JSONObject send(Map<String, String> body) {
        body.put("vnp_SecureHash", Hmac.hex("HmacSHA512", hashSecret, String.join("|", body.values())));
        return http.post(name(), apiUrl, body, Duration.ofSeconds(8));
    }

    private static String signedQuery(Map<String, String> sorted) {
        return sorted.entrySet().stream()
                .filter(e -> e.getValue() != null && !e.getValue().isEmpty())
                .map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
                .collect(Collectors.joining("&"));
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static String vietnamTime(LocalDateTime serverTime) {
        return serverTime.atZone(ZoneId.systemDefault()).withZoneSameInstant(VIETNAM).format(TIME);
    }
}
