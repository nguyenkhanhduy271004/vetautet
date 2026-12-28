package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.application.model.promotion.PromotionDetailDTO;
import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.enums.PromotionKind;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
import com.vetautet.ddd.grpc.order.AdminSavePromotionRequest;
import com.vetautet.ddd.grpc.order.PromotionInfo;
import com.vetautet.ddd.grpc.order.PromotionItemInfo;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

final class PromotionGrpcMapper {

    private PromotionGrpcMapper() {
    }

    static Promotion toPromotion(AdminSavePromotionRequest request) {
        return new Promotion()
                .setId(OrderGrpcMapper.toNullableLong(request.getId()))
                .setKind(PromotionKind.valueOf(request.getKind()))
                .setName(request.getName().trim())
                .setDescription(request.getDescription().trim())
                .setDiscountPercent(request.getDiscountPercent())
                .setStartsAt(LocalDateTime.parse(request.getStartsAt()))
                .setEndsAt(LocalDateTime.parse(request.getEndsAt()))
                .setMaxTickets(request.getMaxTickets());
    }

    /** proto3 has no null message: an unknown promotion is the default one, with id 0. */
    static PromotionInfo toProto(PromotionDetailDTO detail) {
        if (detail == null) {
            return PromotionInfo.getDefaultInstance();
        }
        PromotionInfo.Builder builder = toProto(detail.promotion()).toBuilder();
        detail.items().forEach(item -> builder.addItems(toProto(item)));
        return builder.build();
    }

    static PromotionInfo toProto(Promotion promotion) {
        return PromotionInfo.newBuilder()
                .setId(promotion.getId())
                .setKind(promotion.getKind().name())
                .setName(promotion.getName())
                .setDescription(promotion.getDescription())
                .setDiscountPercent(promotion.getDiscountPercent())
                .setStartsAt(format(promotion.getStartsAt()))
                .setEndsAt(format(promotion.getEndsAt()))
                .setPublished(promotion.isPublished())
                .setItemCount(promotion.getItemCount())
                .setMaxTickets(promotion.getMaxTickets())
                .setTicketsSold(promotion.getTicketsSold())
                .build();
    }

    static PromotionItemInfo toProto(PromotionItem item) {
        return PromotionItemInfo.newBuilder()
                .setTicketItemId(item.getTicketItemId())
                .setTripId(item.getTripId())
                .setTrainName(item.getTrainName())
                .setDepartureTime(format(item.getDepartureTime()))
                .setOriginCode(item.getOriginCode())
                .setOriginName(item.getOriginName())
                .setDestinationCode(item.getDestinationCode())
                .setDestinationName(item.getDestinationName())
                .setSeatClass(item.getSeatClass() == null ? "" : item.getSeatClass())
                .setRegularPrice(item.getRegularPrice())
                .setSalePrice(item.getSalePrice() == null ? 0 : item.getSalePrice())
                .build();
    }

    private static String format(LocalDateTime value) {
        return value.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }
}
