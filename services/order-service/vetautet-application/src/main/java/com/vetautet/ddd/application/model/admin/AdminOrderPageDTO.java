package com.vetautet.ddd.application.model.admin;

import com.vetautet.ddd.domain.model.valueobject.AdminOrderRow;

import java.util.List;

public record AdminOrderPageDTO(List<AdminOrderRow> orders, long total, int page, int limit) {
}
