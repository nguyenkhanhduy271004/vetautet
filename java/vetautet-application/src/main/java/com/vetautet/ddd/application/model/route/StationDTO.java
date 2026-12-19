package com.vetautet.ddd.application.model.route;

import lombok.Data;
import lombok.experimental.Accessors;

@Data
@Accessors(chain = true)
public class StationDTO {

    private Long id;
    private String code;
    private String name;
    private String region;
}
