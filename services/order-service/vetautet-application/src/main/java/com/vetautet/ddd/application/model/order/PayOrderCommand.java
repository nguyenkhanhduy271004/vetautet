package com.vetautet.ddd.application.model.order;

import lombok.Data;
import lombok.experimental.Accessors;

@Data
@Accessors(chain = true)
public class PayOrderCommand {

    private Long userId;
    private String paymentMethod;

    /** For methods paid on a provider's page: */
    private String clientIp;
    private String locale;
    /** Public address of the BFF, where the provider sends the customer and the result. */
    private String callbackBaseUrl;
    /** Page of the web or mobile app to go back to afterwards. */
    private String returnUrl;
}
