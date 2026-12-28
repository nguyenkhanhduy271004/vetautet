package com.vetautet.ddd.domain.model.enums;

/** Who travels, and what they pay. Customers read the same rules in apps/bff/knowledge/policies/uu-dai.md. */
public enum PassengerType {
    ADULT(0),
    /** 6 to under 10 years; younger children only need a ticket for a seat of their own. */
    CHILD(25),
    /** 60 years and older. */
    SENIOR(15),
    STUDENT(10),
    /** Severely disabled. */
    DISABLED(30);

    private static final long ROUND_TO = 1000;

    private final int discountPercent;

    PassengerType(int discountPercent) {
        this.discountPercent = discountPercent;
    }

    /** The concession price, or the promotion price when that is lower: discounts never add up. */
    public long price(long regularPrice, Long salePrice) {
        long concession = discountPercent == 0 ? regularPrice
                : Math.round(regularPrice * (100 - discountPercent) / 100.0 / ROUND_TO) * ROUND_TO;
        return salePrice == null ? concession : Math.min(concession, salePrice);
    }

    /** Blank means an adult: clients from before concession fares send nothing. */
    public static PassengerType of(String name) {
        return name == null || name.isBlank() ? ADULT : valueOf(name);
    }
}
