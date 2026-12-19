package com.vetautet.ddd.infrastructure.persistence.partition;

// Only MONTHLY_TABLES are split per month; per-order tables stay whole so their UNIQUE keys remain global.
public final class TableNames {

    public static final String TICKET = "ticket";
    public static final String TICKET_ITEM = "ticket_item";
    public static final String OUTBOX_MESSAGE = "outbox_message";

    public static final String PAYMENT_TRANSACTION = "payment_transaction";
    public static final String INVENTORY_RESERVATION = "inventory_reservation";
    public static final String SHIPPING_ORDER = "shipping_order";
    public static final String SAGA_INSTANCE = "saga_instance";
    public static final String SAGA_STEP_LOG = "saga_step_log";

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
