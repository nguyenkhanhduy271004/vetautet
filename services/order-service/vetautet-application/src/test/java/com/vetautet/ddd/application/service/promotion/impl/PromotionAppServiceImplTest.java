package com.vetautet.ddd.application.service.promotion.impl;

import com.vetautet.ddd.domain.model.entity.Promotion;
import com.vetautet.ddd.domain.model.enums.PromotionKind;
import com.vetautet.ddd.domain.model.valueobject.PromotionItem;
import com.vetautet.ddd.domain.repository.PromotionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PromotionAppServiceImplTest {

    private static final LocalDateTime NOW = LocalDateTime.now();

    @Mock
    private PromotionRepository promotions;
    @InjectMocks
    private PromotionAppServiceImpl service;
    @Captor
    private ArgumentCaptor<List<PromotionItem>> items;

    @Test
    void computesSalePricesRoundedDownToAThousand() {
        when(promotions.findSellableItems(any())).thenReturn(List.of(item(1L, 850_000), item(2L, 1_400_000)));

        service.save(promotion(15), List.of(1L, 2L, 2L));

        verify(promotions).replaceItems(any(), items.capture());
        assertThat(items.getValue()).extracting(PromotionItem::getSalePrice).containsExactly(722_000L, 1_190_000L);
    }

    @Test
    void refusesSeatClassesThatAreNotOnSale() {
        assertThatIllegalArgumentException().isThrownBy(() -> service.save(promotion(15), List.of(9L)));
        verify(promotions, never()).save(any());
    }

    @Test
    void refusesBadDiscountsAndPeriods() {
        assertThatIllegalArgumentException().isThrownBy(() -> service.save(promotion(0), List.of()));
        assertThatIllegalArgumentException().isThrownBy(() -> service.save(promotion(91), List.of()));
        assertThatIllegalArgumentException().isThrownBy(
                () -> service.save(promotion(15).setEndsAt(NOW.minusDays(1)), List.of()));
    }

    @Test
    void anEventWithoutADiscountHasNoSeatClasses() {
        service.save(promotion(0).setKind(PromotionKind.SPECIAL_EVENT), List.of(1L));
        verify(promotions).replaceItems(null, List.of());
    }

    @Test
    void hidesASoldOutDiscountFromCustomers() {
        Promotion open = promotion(15).setId(1L).setMaxTickets(50).setTicketsSold(49);
        Promotion soldOut = promotion(15).setId(2L).setMaxTickets(50).setTicketsSold(50);
        when(promotions.findPublic(any(), any())).thenReturn(List.of(open, soldOut));
        when(promotions.findItems(anyLong(), any())).thenReturn(List.of(item(1L, 850_000)));

        assertThat(service.listPublic()).extracting(detail -> detail.promotion().getId()).containsExactly(1L);
    }

    @Test
    void refusesANegativeLimit() {
        assertThatIllegalArgumentException().isThrownBy(() -> service.save(promotion(15).setMaxTickets(-1), List.of()));
    }

    @Test
    void publishesOnlyWhatCustomersCanUse() {
        when(promotions.findById(1L)).thenReturn(promotion(15).setId(1L));
        assertThatIllegalArgumentException().isThrownBy(() -> service.setPublished(1L, true));
        when(promotions.findById(1L)).thenReturn(promotion(15).setId(1L).setItemCount(1).setStartsAt(NOW.minusDays(3)).setEndsAt(NOW.minusDays(1)));
        assertThatIllegalArgumentException().isThrownBy(() -> service.setPublished(1L, true));
        verify(promotions, never()).setPublished(anyLong(), anyBoolean());
    }

    @Test
    void aPublishedPromotionMustBeWithdrawnBeforeItIsDeleted() {
        when(promotions.findById(1L)).thenReturn(promotion(15).setId(1L).setPublished(true));
        assertThatIllegalArgumentException().isThrownBy(() -> service.delete(1L));
        verify(promotions, never()).delete(anyLong());
    }

    private static Promotion promotion(int percent) {
        return new Promotion().setKind(PromotionKind.FLASH_SALE).setName("Flash sale").setDescription("")
                .setDiscountPercent(percent).setStartsAt(NOW).setEndsAt(NOW.plusHours(2));
    }

    private static PromotionItem item(long id, long price) {
        return new PromotionItem().setTicketItemId(id).setRegularPrice(price);
    }
}
