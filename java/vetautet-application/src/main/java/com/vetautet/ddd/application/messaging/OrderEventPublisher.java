package com.vetautet.ddd.application.messaging;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetautet.ddd.domain.messaging.MessageTopics;
import com.vetautet.ddd.domain.model.entity.OutboxMessage;
import com.vetautet.ddd.domain.repository.OutboxRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Writes {@link OrderEvent}s to the outbox; the OutboxDispatcher ships them to Kafka. */
@Component
@Slf4j
public class OrderEventPublisher {

    private final OutboxRepository outboxRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public OrderEventPublisher(OutboxRepository outboxRepository) {
        this.outboxRepository = outboxRepository;
    }

    // MANDATORY: the event must commit or roll back together with the status change it reports.
    @Transactional(propagation = Propagation.MANDATORY)
    public void enqueue(OrderEvent event) {
        if (event == null) {
            return;
        }
        outboxRepository.insert(new OutboxMessage()
                .setMessageId(event.getEventId())
                .setAggregateType("ORDER")
                .setAggregateId(event.getOrderNumber())
                .setTopic(MessageTopics.ORDER_EVENTS)
                .setMessageKey(event.getOrderNumber())
                .setPayload(encode(event)));
        log.debug("Queued {} for order {}", event.getType(), event.getOrderNumber());
    }

    private String encode(OrderEvent event) {
        try {
            return objectMapper.writeValueAsString(event);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to encode order event for " + event.getOrderNumber(), e);
        }
    }
}
