package com.vetautet.ddd.application.service.promotion.impl;

import com.vetautet.ddd.application.model.promotion.PromotionDetailDTO;
import com.vetautet.ddd.application.service.promotion.PromotionAppService;
import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.enums.PromotionKind;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@Slf4j
public class PromotionAppServiceImpl implements PromotionAppService {

    static final int MAX_DISCOUNT_PERCENT = 90;
    /** How early a promotion is announced to customers. */
    private static final int ANNOUNCE_DAYS = 14;

    private final PromotionRepository promotions;

    public PromotionAppServiceImpl(PromotionRepository promotions) {
        this.promotions = promotions;
    }

    @Override
    public List<Promotion> list() {
        return promotions.findAll();
    }

    @Override
    public List<PromotionDetailDTO> listPublic() {
        LocalDateTime now = LocalDateTime.now();
        return promotions.findPublic(now, now.plusDays(ANNOUNCE_DAYS)).stream()
                .map(promotion -> new PromotionDetailDTO(promotion, promotions.findItems(promotion.getId(), now)))
                // A discount that is sold out, or whose trips have all left, is nothing a customer can use.
                .filter(detail -> detail.promotion().getDiscountPercent() == 0
                        || !detail.items().isEmpty() && !detail.promotion().isSoldOut())
                .toList();
    }

    @Override
    public PromotionDetailDTO get(Long id) {
        Promotion promotion = promotions.findById(id);
        return promotion == null ? null : new PromotionDetailDTO(promotion, promotions.findItems(id, null));
    }

    @Override
    public List<PromotionItem> sellableItems() {
        return promotions.findSellableItems(LocalDateTime.now());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PromotionDetailDTO save(Promotion promotion, List<Long> ticketItemIds) {
        Promotion existing = promotion.getId() == null ? null : require(promotion.getId());
        validate(promotion);
        if (promotion.getDiscountPercent() == 0) {
            promotion.setMaxTickets(0);
        }
        List<PromotionItem> items = promotion.getDiscountPercent() == 0
                ? List.of() : price(promotion, ticketItemIds);
        if (existing != null && existing.isPublished()) {
            requirePublishable(promotion, items.size());
        }
        promotions.save(promotion);
        promotions.replaceItems(promotion.getId(), items);
        log.info("Saved promotion {} '{}' (-{}%, {} seat classes)",
                promotion.getId(), promotion.getName(), promotion.getDiscountPercent(), items.size());
        return get(promotion.getId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PromotionDetailDTO setPublished(Long id, boolean published) {
        Promotion promotion = require(id);
        if (published) {
            requirePublishable(promotion, promotion.getItemCount());
        }
        promotions.setPublished(id, published);
        log.info("Promotion {} '{}' {}", id, promotion.getName(), published ? "published" : "withdrawn");
        return get(id);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void delete(Long id) {
        if (require(id).isPublished()) {
            throw new IllegalArgumentException("Withdraw the promotion before deleting it");
        }
        promotions.delete(id);
    }

    private Promotion require(Long id) {
        Promotion promotion = promotions.findById(id);
        if (promotion == null) {
            throw new IllegalArgumentException("Unknown promotion " + id);
        }
        return promotion;
    }

    /** Seat classes already in the promotion stay valid after their train left; new ones must be on sale. */
    private List<PromotionItem> price(Promotion promotion, List<Long> ticketItemIds) {
        Stream<PromotionItem> known = promotion.getId() == null
                ? Stream.empty() : promotions.findItems(promotion.getId(), null).stream();
        Map<Long, PromotionItem> choices = Stream.concat(sellableItems().stream(), known)
                .collect(Collectors.toMap(PromotionItem::getTicketItemId, Function.identity(), (a, b) -> a));
        return ticketItemIds.stream().distinct().map(id -> {
            PromotionItem item = choices.get(id);
            if (item == null) {
                throw new IllegalArgumentException("Ticket item " + id + " is not on sale");
            }
            return item.setSalePrice(promotion.salePriceOf(item.getRegularPrice()));
        }).toList();
    }

    private static void validate(Promotion promotion) {
        if (promotion.getName() == null || promotion.getName().isBlank()) {
            throw new IllegalArgumentException("A promotion needs a name");
        }
        if (!promotion.getStartsAt().isBefore(promotion.getEndsAt())) {
            throw new IllegalArgumentException("The start must be before the end");
        }
        int minimum = promotion.getKind() == PromotionKind.FLASH_SALE ? 1 : 0;
        if (promotion.getDiscountPercent() < minimum || promotion.getDiscountPercent() > MAX_DISCOUNT_PERCENT) {
            throw new IllegalArgumentException("The discount must be " + minimum + "-" + MAX_DISCOUNT_PERCENT + "%");
        }
        if (promotion.getMaxTickets() < 0) {
            throw new IllegalArgumentException("The ticket limit cannot be negative");
        }
    }

    private static void requirePublishable(Promotion promotion, int itemCount) {
        if (!promotion.getEndsAt().isAfter(LocalDateTime.now())) {
            throw new IllegalArgumentException("The promotion is already over");
        }
        if (promotion.getDiscountPercent() > 0 && itemCount == 0) {
            throw new IllegalArgumentException("Choose at least one seat class to discount");
        }
    }
}
