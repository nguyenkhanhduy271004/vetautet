package com.vetautet.ddd.application.service.order;

import com.vetautet.ddd.domain.model.enums.PassengerType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PassengerTypeTest {

    @Test
    void concessionsComeOffTheRegularPrice() {
        assertEquals(500_000, PassengerType.ADULT.price(500_000, null));
        assertEquals(375_000, PassengerType.CHILD.price(500_000, null));
        assertEquals(425_000, PassengerType.SENIOR.price(500_000, null));
        assertEquals(450_000, PassengerType.STUDENT.price(500_000, null));
        assertEquals(350_000, PassengerType.DISABLED.price(500_000, null));
    }

    @Test
    void roundsToWholeThousands() {
        assertEquals(338_000, PassengerType.CHILD.price(450_000, null));
    }

    @Test
    void takesTheLowerOfConcessionAndPromotionNeverBoth() {
        assertEquals(375_000, PassengerType.CHILD.price(500_000, 400_000L));
        assertEquals(300_000, PassengerType.CHILD.price(500_000, 300_000L));
        assertEquals(400_000, PassengerType.ADULT.price(500_000, 400_000L));
    }

    @Test
    void aMissingTypeIsAnAdultAndAnUnknownOneIsRefused() {
        assertEquals(PassengerType.ADULT, PassengerType.of(null));
        assertEquals(PassengerType.ADULT, PassengerType.of(" "));
        assertThrows(IllegalArgumentException.class, () -> PassengerType.of("VIP"));
    }
}
