package com.vetautet.ddd.controller.resource.grpc;

import net.devh.boot.grpc.server.serverfactory.GrpcServerConfigurer;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Bounds how many gRPC calls run at once.
 *
 * grpc-java's default executor is an unbounded cached pool: 1000 concurrent PlaceOrder calls from
 * the gateway meant 1000 threads racing for the 50 Hikari connections, and after the 3s
 * connection-timeout a quarter of the orders failed with gRPC UNKNOWN -> HTTP 500 (gateway
 * benchmark, 1000 users). The HTTP side never showed it because Tomcat's own pool caps the work.
 *
 * With a fixed pool the excess calls wait in the queue instead and are served as connections free
 * up: latency grows under overload, but no order fails for lack of a connection. Keep the size
 * below spring.datasource.hikari.maximum-pool-size so the Kafka saga workers and the outbox
 * dispatcher, which share that pool, still get connections at peak.
 *
 * The executor is deliberately not a bean: an Executor bean would switch off Spring Boot's own
 * applicationTaskExecutor (it is @ConditionalOnMissingBean(Executor.class)).
 */
@Configuration
public class GrpcServerConfig implements DisposableBean {

    private final ThreadPoolExecutor executor;

    public GrpcServerConfig(@Value("${vetautet.grpc.server.worker-threads:40}") int threads) {
        AtomicInteger seq = new AtomicInteger();
        this.executor = new ThreadPoolExecutor(threads, threads, 60, TimeUnit.SECONDS, new LinkedBlockingQueue<>(),
                runnable -> {
                    Thread thread = new Thread(runnable, "grpc-worker-" + seq.incrementAndGet());
                    thread.setDaemon(true);
                    return thread;
                });
    }

    @Bean
    public GrpcServerConfigurer boundedGrpcExecutor() {
        return serverBuilder -> serverBuilder.executor(executor);
    }

    @Override
    public void destroy() {
        executor.shutdown();
    }
}
