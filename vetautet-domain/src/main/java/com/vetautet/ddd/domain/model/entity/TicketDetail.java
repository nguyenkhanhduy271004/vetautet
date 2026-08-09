package com.vetautet.ddd.domain.model.entity;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

import java.util.Date;

/** A sellable ticket class (table {@code ticket_item}). Mapping lives in the MyBatis XML. */
@Data
@Accessors(chain = true)
@NoArgsConstructor
@AllArgsConstructor
public class TicketDetail {

    private Long id;
    private String name;
    private String description;
    private int stockInitial;
    private int stockAvailable;
    private boolean isStockPrepared;
    private Long priceOriginal;
    private Long priceFlash;
    private Date saleStartTime;
    private Date saleEndTime;
    private int status;
    private Long activityId;
    private Date updatedAt;
    private Date createdAt;
}
