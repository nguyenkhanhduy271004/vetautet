package com.vetautet.ddd.infrastructure.gateway.online;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderException;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderNotCalledException;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Calls the payment providers, each behind its own circuit breaker: when one stops answering, its calls fail at
 * once instead of holding a thread until the timeout. Nothing is retried here, a timed-out refund may have worked.
 */
@Component
class JsonHttpClient {

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final CircuitBreakerRegistry breakers;

    JsonHttpClient(CircuitBreakerRegistry breakers) {
        this.breakers = breakers;
    }

    /**
     * Providers describe refusals in the body, whatever the HTTP status, so the body is always returned.
     * A refusal is an answer; only 5xx, unreadable, missing and slow answers count against the provider.
     */
    JSONObject post(String provider, String url, Map<String, ?> body, Duration timeout) {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(timeout)
                .header("Content-Type", "application/json; charset=UTF-8")
                .POST(HttpRequest.BodyPublishers.ofString(JSON.toJSONString(body)))
                .build();
        CircuitBreaker breaker = breakers.circuitBreaker(provider);
        try {
            breaker.acquirePermission();
        } catch (CallNotPermittedException e) {
            throw new ProviderNotCalledException(provider + " is failing, not calling it for now", e);
        }
        long start = System.nanoTime();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            JSONObject json = parse(url, response);
            if (response.statusCode() >= 500) {
                breaker.onError(System.nanoTime() - start, TimeUnit.NANOSECONDS,
                        new ProviderException("HTTP " + response.statusCode() + " from " + url));
            } else {
                breaker.onSuccess(System.nanoTime() - start, TimeUnit.NANOSECONDS);
            }
            return json;
        } catch (InterruptedException e) {
            // Says nothing about the provider, but the permission has to be given back.
            breaker.releasePermission();
            Thread.currentThread().interrupt();
            throw new ProviderException("Interrupted while calling " + url, e);
        } catch (IOException e) {
            breaker.onError(System.nanoTime() - start, TimeUnit.NANOSECONDS, e);
            throw new ProviderException("No answer from " + url, e);
        } catch (RuntimeException e) {
            breaker.onError(System.nanoTime() - start, TimeUnit.NANOSECONDS, e);
            throw e;
        }
    }

    private static JSONObject parse(String url, HttpResponse<String> response) {
        JSONObject json;
        try {
            json = JSON.parseObject(response.body());
        } catch (com.alibaba.fastjson.JSONException e) {
            throw new ProviderException("Answer from " + url + " is not JSON", e);
        }
        if (json == null) {
            throw new ProviderException("Empty answer from " + url + " - HTTP " + response.statusCode());
        }
        return json;
    }
}
