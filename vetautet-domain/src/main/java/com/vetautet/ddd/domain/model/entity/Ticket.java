package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.util.Date;

/** A ticket sale event (table {@code ticket}). Plain POJO - mapping lives in the MyBatis XML. */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class Ticket {

    private Long id;

    private String name;
    private String description;
    private Date startTime;
    private Date endTime;
    private int status;
    private Date updatedAt;
    private Date createdAt;

}
