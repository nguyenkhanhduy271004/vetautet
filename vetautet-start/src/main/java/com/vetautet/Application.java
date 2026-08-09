package com.vetautet;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Entry point.
 *
 * <p>{@code @EnableScheduling} is required, not optional: the outbox dispatcher, the stock warm-up,
 * the monthly partition roll-forward and the saga reconciliation sweep are all {@code @Scheduled}.
 * Without it the application starts fine and then quietly never publishes a single saga message.
 */
@SpringBootApplication
@EnableScheduling
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
