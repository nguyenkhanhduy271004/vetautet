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
public class Station {

    private Long id;
    private String code;
    private String name;
    private String region;
    private LocalDateTime updatedAt;
    private LocalDateTime createdAt;
}
