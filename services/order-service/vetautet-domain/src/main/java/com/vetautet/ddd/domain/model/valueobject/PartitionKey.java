package com.vetautet.ddd.domain.model.valueobject;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Objects;
import java.util.regex.Pattern;

/** Validated as yyyyMM so MyBatis can safely interpolate it via {@code ${table}}; never from user input. */
public final class PartitionKey {

    private static final Pattern VALID = Pattern.compile("^\\d{6}$");
    private static final DateTimeFormatter FORMATTER = DateTimeFormatter.ofPattern("yyyyMM");

    private final String value;

    private PartitionKey(String value) {
        if (value == null || !VALID.matcher(value).matches()) {
            throw new IllegalArgumentException("Partition key must look like yyyyMM, got: " + value);
        }
        int month = Integer.parseInt(value.substring(4));
        if (month < 1 || month > 12) {
            throw new IllegalArgumentException("Invalid month in partition key: " + value);
        }
        this.value = value;
    }

    public static PartitionKey of(YearMonth yearMonth) {
        return new PartitionKey(yearMonth.format(FORMATTER));
    }

    public static PartitionKey of(LocalDateTime dateTime) {
        return of(YearMonth.from(dateTime));
    }

    public static PartitionKey current() {
        return of(YearMonth.now());
    }

    public static PartitionKey parse(String raw) {
        return new PartitionKey(raw);
    }

    public static PartitionKey fromOrderNumber(String orderNumber) {
        return new PartitionKey(OrderNumber.extractPartition(orderNumber));
    }

    public String table(String baseTable) {
        return baseTable + "_" + value;
    }

    public PartitionKey plusMonths(int months) {
        return of(toYearMonth().plusMonths(months));
    }

    public YearMonth toYearMonth() {
        return YearMonth.parse(value, FORMATTER);
    }

    public String value() {
        return value;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof PartitionKey other)) {
            return false;
        }
        return value.equals(other.value);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(value);
    }

    @Override
    public String toString() {
        return value;
    }
}
