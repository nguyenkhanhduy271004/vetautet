package com.vetautet.ddd.domain.model.valueobject;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Monthly partition key ({@code yyyyMM}) used to resolve {@code ticket_order_yyyyMM} and
 * {@code ticket_order_details_yyyyMM}.
 *
 * <p>The value is validated against {@code ^\d{6}$} in the constructor. That invariant is what
 * makes it safe for the MyBatis statements to interpolate the table name with {@code ${table}} -
 * a table name can only be produced here, never taken from user input.
 */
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

    /**
     * Derive the partition from an order number.
     *
     * <p>Because the month is embedded in the order number, every later saga step resolves the
     * same monthly table without a lookup - including for an order placed at 23:59 on the last
     * day of a month and paid the next morning.
     */
    public static PartitionKey fromOrderNumber(String orderNumber) {
        return new PartitionKey(OrderNumber.extractPartition(orderNumber));
    }

    /** {@code ticket_order} + {@code 202503} -> {@code ticket_order_202503}. */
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
