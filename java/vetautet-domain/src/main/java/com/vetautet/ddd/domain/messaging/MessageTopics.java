package com.vetautet.ddd.domain.messaging;

// Topic and consumer-group names shared by the publishers (outbox) and the listeners.
// Every message is keyed by order number so one order's steps stay ordered within a partition.
public final class MessageTopics {

    private static final String PREFIX = "vetautet.";

    public static final String COMMAND_PAYMENT = PREFIX + "saga.command.payment";
    public static final String COMMAND_INVENTORY = PREFIX + "saga.command.inventory";
    public static final String COMMAND_SHIPPING = PREFIX + "saga.command.shipping";

    public static final String SAGA_REPLY = PREFIX + "saga.reply";

    public static final String ORDER_EVENTS = PREFIX + "order.events";

    public static final String ORDER_PAYMENT_TIMEOUT = PREFIX + "order.payment-timeout";

    public static final String DEAD_LETTER = PREFIX + "saga.dlt";

    // Overridable prefix: a second instance on a shared broker would otherwise join these groups and split the partitions.
    public static final String GROUP_ORCHESTRATOR = "${vetautet.kafka.group-prefix:vetautet}-saga-orchestrator";
    public static final String GROUP_PAYMENT = "${vetautet.kafka.group-prefix:vetautet}-payment-worker";
    public static final String GROUP_INVENTORY = "${vetautet.kafka.group-prefix:vetautet}-inventory-worker";
    public static final String GROUP_SHIPPING = "${vetautet.kafka.group-prefix:vetautet}-shipping-worker";
    public static final String GROUP_PAYMENT_TIMEOUT = "${vetautet.kafka.group-prefix:vetautet}-payment-timeout-worker";

    private MessageTopics() {
    }
}
