package com.vetautet.ddd.application.service.admin;

import com.vetautet.ddd.application.model.admin.AdminOrderPageDTO;
import com.vetautet.ddd.application.model.admin.AdminOrderQuery;
import com.vetautet.ddd.application.model.admin.AdminOverviewDTO;

import java.time.LocalDate;

/** Business figures for the back office. Dates are inclusive on both ends. */
public interface AdminReportAppService {

    AdminOverviewDTO overview(LocalDate from, LocalDate to);

    AdminOrderPageDTO orders(AdminOrderQuery query);
}
