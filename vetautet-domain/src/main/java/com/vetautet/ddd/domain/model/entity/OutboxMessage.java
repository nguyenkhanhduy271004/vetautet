package com.vetautet.ddd.domain.model.entity;

import com.vetautet.ddd.domain.model.enums.OutboxStatus;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class OutboxMessage {

    private Long id;

    private String messageId;

    private String aggregateType;

    private String aggregateId;

    private String topic;

    /** One order always lands on one partition, so its steps keep their order. */
    private String messageKey;

    private String payload;

    private int status;

    private int retryCount;
    private String lastError;

    private LocalDateTime createdAt;
    private LocalDateTime sentAt;

    public OutboxStatus statusEnum() {
        return OutboxStatus.fromCode(status);
    }
}
