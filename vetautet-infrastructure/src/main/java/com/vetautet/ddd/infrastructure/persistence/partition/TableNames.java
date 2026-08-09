package com.vetautet.ddd.infrastructure.persistence.partition;

/**
 * Base names of the physical tables.
 *
 * <p>Only {@link #MONTHLY_TABLES} are split per month ({@code <base>_yyyyMM}) - they are the only
 * ones that grow without bound. The per-order tables stay whole, which also keeps
 * UNIQUE({@code saga_step_log.message_id}) and UNIQUE({@code order_number}) global rather than
 * scoped to a month.
 */
public final class TableNames {

    /** Reference data. */
    public static final String TICKET = "ticket";
    public static final String TICKET_ITEM = "ticket_item";
    public static final String OUTBOX_MESSAGE = "outbox_message";

    /** One row per order - single tables. */
    public static final String PAYMENT_TRANSACTION = "payment_transaction";
    public static final String INVENTORY_RESERVATION = "inventory_reservation";
    public static final String SHIPPING_ORDER = "shipping_order";
    public static final String SAGA_INSTANCE = "saga_instance";
    public static final String SAGA_STEP_LOG = "saga_step_log";

    /** Partitioned by month, cloned from {@code <base>_template}. */
    public static final String TICKET_ORDER = "ticket_order";
    public static final String TICKET_ORDER_DETAILS = "ticket_order_details";

    public static final String TEMPLATE_SUFFIX = "_template";

    public static final String[] MONTHLY_TABLES = {
            TICKET_ORDER,
            TICKET_ORDER_DETAILS
    };

    private TableNames() {
    }

    public static String templateOf(String baseTable) {
        return baseTable + TEMPLATE_SUFFIX;
    }
}
