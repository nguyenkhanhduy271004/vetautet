package com.vetautet.ddd.domain.model.valueobject;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * Order number: {@code ORD} + {@code yyyyMM} + 12 digits, e.g. {@code ORD202503174852900137}.
 *
 * <p>The month is embedded so {@link PartitionKey#fromOrderNumber(String)} can resolve the
 * physical table without a query. The 12-digit tail combines a timestamp, an in-process counter
 * and a random suffix; the UNIQUE constraint on {@code order_number} is the final backstop.
 */
public final class OrderNumber {

    public static final String PREFIX = "ORD";
    private static final int PARTITION_START = PREFIX.length();
    private static final int PARTITION_END = PARTITION_START + 6;
    private static final int TOTAL_LENGTH = PARTITION_END + 12;

    private static final Pattern VALID = Pattern.compile("^ORD\\d{18}$");
    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("yyyyMM");
    private static final AtomicLong SEQUENCE = new AtomicLong();

    private OrderNumber() {
    }

    public static String generate() {
        return generate(LocalDateTime.now());
    }

    public static String generate(LocalDateTime orderDate) {
        long secondOfMonth = ((long) (orderDate.getDayOfMonth() - 1) * 86_400L)
                + orderDate.toLocalTime().toSecondOfDay();
        long timePart = secondOfMonth % 1_000_000L;
        long seqPart = SEQUENCE.incrementAndGet() % 1_000L;   // separates orders in the same second
        long randomPart = ThreadLocalRandom.current().nextInt(1_000);  // separates instances

        return PREFIX
                + orderDate.format(MONTH)
                + String.format("%06d%03d%03d", timePart, seqPart, randomPart);
    }

    public static boolean isValid(String orderNumber) {
        return orderNumber != null
                && orderNumber.length() == TOTAL_LENGTH
                && VALID.matcher(orderNumber).matches();
    }

    public static String extractPartition(String orderNumber) {
        if (!isValid(orderNumber)) {
            throw new IllegalArgumentException("Malformed order number: " + orderNumber);
        }
        return orderNumber.substring(PARTITION_START, PARTITION_END);
    }
}
