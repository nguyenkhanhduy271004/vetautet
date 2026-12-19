package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.time.LocalDateTime;

@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class Seat {

    private Long id;
    private Long ticketItemId;
    private String seatNumber;
    private int status;
    private LocalDateTime updatedAt;
    private LocalDateTime createdAt;
}
