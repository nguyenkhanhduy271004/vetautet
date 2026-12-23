package com.vetautet.ddd.domain.model.valueobject;

import lombok.Data;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

/** Search criteria of the back-office order list. Null means "not filtered". */
@Data
@Accessors(chain = true)
public class AdminOrderFilter {

    private LocalDateTime from;
    private LocalDateTime to;
    private Integer status;
    private boolean needsAttention;
    private String keyword;
    private Long userId;
    private LocalDateTime stuckBefore;
    private int limit;
    private int offset;
}
