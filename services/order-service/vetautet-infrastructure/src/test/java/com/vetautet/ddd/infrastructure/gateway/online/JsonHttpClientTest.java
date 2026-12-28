package com.vetautet.ddd.infrastructure.gateway.online;

import com.sun.net.httpserver.HttpServer;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderException;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderNotCalledException;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker.State;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JsonHttpClientTest {

    private final CircuitBreakerRegistry breakers = CircuitBreakerRegistry.of(CircuitBreakerConfig.custom()
            .slidingWindowSize(2).minimumNumberOfCalls(2).permittedNumberOfCallsInHalfOpenState(1).build());
    private final JsonHttpClient client = new JsonHttpClient(breakers);
    private final AtomicInteger calls = new AtomicInteger();
    private final ExecutorService executor = Executors.newCachedThreadPool();

    private HttpServer server;
    private volatile int status = 200;
    private volatile String body = "{\"resultCode\":0}";
    private volatile long delayMs = 0;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(executor);
        server.createContext("/", exchange -> {
            calls.incrementAndGet();
            try {
                Thread.sleep(delayMs);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
        executor.shutdownNow();
    }

    @Test
    void stopsCallingAProviderThatFailsWithoutTouchingTheOther() {
        body = "<html>Bad gateway</html>";
        assertThatThrownBy(() -> post("momo")).isInstanceOf(ProviderException.class);
        assertThatThrownBy(() -> post("momo")).isInstanceOf(ProviderException.class);

        assertThatThrownBy(() -> post("momo")).isInstanceOf(ProviderNotCalledException.class)
                .hasCauseInstanceOf(CallNotPermittedException.class);
        assertThat(calls).hasValue(2);

        body = "{\"resultCode\":0}";
        assertThat(post("vnpay")).isZero();
    }

    @Test
    void timeoutsOpenTheBreaker() {
        delayMs = 1_000;
        for (int i = 0; i < 2; i++) {
            assertThatThrownBy(() -> client.post("momo", url(), Map.of(), Duration.ofMillis(100)))
                    .isInstanceOf(ProviderException.class);
        }
        assertThat(state("momo")).isEqualTo(State.OPEN);
    }

    @Test
    void aServerErrorCountsButItsBodyIsStillReturned() {
        status = 500;
        body = "{\"resultCode\":99}";
        assertThat(post("momo")).isEqualTo(99);
        assertThat(post("momo")).isEqualTo(99);
        assertThat(state("momo")).isEqualTo(State.OPEN);
    }

    @Test
    void aRefusalIsAnAnswer() {
        status = 400;
        body = "{\"resultCode\":1006}";
        for (int i = 0; i < 4; i++) {
            assertThat(post("momo")).isEqualTo(1006);
        }
        assertThat(state("momo")).isEqualTo(State.CLOSED);
    }

    @Test
    void closesAgainOnceTheProviderAnswers() {
        breakers.circuitBreaker("momo").transitionToOpenState();
        breakers.circuitBreaker("momo").transitionToHalfOpenState();
        assertThat(post("momo")).isZero();
        assertThat(state("momo")).isEqualTo(State.CLOSED);
    }

    @Test
    void anInterruptedCallGivesItsPermissionBack() {
        breakers.circuitBreaker("momo").transitionToOpenState();
        breakers.circuitBreaker("momo").transitionToHalfOpenState();
        Thread.currentThread().interrupt();
        assertThatThrownBy(() -> post("momo")).isInstanceOf(ProviderException.class);
        assertThat(Thread.interrupted()).isTrue();

        assertThat(post("momo")).isZero();
        assertThat(state("momo")).isEqualTo(State.CLOSED);
    }

    private int post(String provider) {
        return client.post(provider, url(), Map.of("a", 1), Duration.ofSeconds(5)).getIntValue("resultCode");
    }

    private State state(String provider) {
        return breakers.circuitBreaker(provider).getState();
    }

    private String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/";
    }
}
