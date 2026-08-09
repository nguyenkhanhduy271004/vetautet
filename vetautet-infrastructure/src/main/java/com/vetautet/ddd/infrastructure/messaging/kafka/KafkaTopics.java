package com.vetautet.ddd.infrastructure.messaging.kafka;

/**
 * Kafka topics of the booking saga - an <b>orchestration</b> saga, not choreography.
 *
 * <pre>
 *   OrderAppService ──(PaymentCommand)──▶ saga.command.payment ──▶ PaymentStepListener
 *                                                                        │
 *                                              saga.reply ◀──(reply)─────┘
 *                                                   │
 *                                          SagaOrchestrator
 *                                                   │
 *                              ┌────────────────────┼────────────────────┐
 *                              ▼                    ▼                    ▼
 *                   saga.command.inventory  saga.command.shipping  order.events
 * </pre>
 *
 * <p>With choreography the flow would exist only as tribal knowledge spread across four
 * codebases, and compensation order would be nearly impossible to reason about. Here one
 * component owns the sequence and its reverse.
 *
 * <p>Every message is keyed by order number, so all steps of one order stay ordered within a
 * partition while different orders still spread out and scale.
 */
public final class KafkaTopics {

    private static final String PREFIX = "vetautet.";

    public static final String COMMAND_PAYMENT = PREFIX + "saga.command.payment";
    public static final String COMMAND_INVENTORY = PREFIX + "saga.command.inventory";
    public static final String COMMAND_SHIPPING = PREFIX + "saga.command.shipping";

    /** Single reply topic - every step reports here, the orchestrator is the only consumer. */
    public static final String SAGA_REPLY = PREFIX + "saga.reply";

    /** Business events for anything outside the saga (analytics, notifications). */
    public static final String ORDER_EVENTS = PREFIX + "order.events";

    /** Messages that failed every retry and need a human. */
    public static final String DEAD_LETTER = PREFIX + "saga.dlt";

    /**
     * Consumer groups. Property placeholders rather than plain constants so the prefix can be
     * overridden with {@code vetautet.kafka.group-prefix} - needed when a second instance runs
     * against a shared broker (an IDE run beside a deployed one), which would otherwise join the
     * same groups and silently split the partitions between them.
     */
    public static final String GROUP_ORCHESTRATOR = "${vetautet.kafka.group-prefix:vetautet}-saga-orchestrator";
    public static final String GROUP_PAYMENT = "${vetautet.kafka.group-prefix:vetautet}-payment-worker";
    public static final String GROUP_INVENTORY = "${vetautet.kafka.group-prefix:vetautet}-inventory-worker";
    public static final String GROUP_SHIPPING = "${vetautet.kafka.group-prefix:vetautet}-shipping-worker";

    private KafkaTopics() {
    }
}
