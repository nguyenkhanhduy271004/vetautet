import { Injectable } from '@nestjs/common';
import { INTL_LOCALE, type Locale } from '../i18n/i18n.constants.js';
import { I18nService } from '../i18n/i18n.service.js';
import { AdminNotificationType, CUSTOMER_RETURN } from './notification.constants.js';
import type { AdminNotification } from './notification.types.js';

/**
 * Renders a notification's title/message from its type + data in the viewer's language
 * (templates live in i18n_message under notification.<TYPE>.*). The stored title/message
 * columns are only the Vietnamese fallback.
 */
@Injectable()
export class NotificationLocalizer {
  constructor(private readonly i18n: I18nService) {}

  render(type: AdminNotificationType, data: Record<string, unknown>, locale: Locale) {
    const amount = typeof data.totalAmount === 'number' && !Number.isNaN(data.totalAmount)
      ? ` · ${new Intl.NumberFormat(INTL_LOCALE[locale]).format(data.totalAmount)} ₫`
      : '';
    const args = {
      orderNumber: String(data.orderNumber ?? ''),
      username: String(data.username ?? ''),
      quantity: data.quantity !== undefined && data.quantity !== null ? String(data.quantity) : '?',
      paymentMethod: data.paymentMethod ? String(data.paymentMethod) : '',
      reason: data.reason ? String(data.reason) : '',
      amount,
    };
    let messageKey = `notification.${type}.message`;
    if (type === AdminNotificationType.ORDER_PAYMENT_SUBMITTED && !args.paymentMethod) {
      messageKey = `notification.${type}.messageNoMethod`;
    } else if (type === AdminNotificationType.ORDER_CANCELLED && !args.reason) {
      messageKey = `notification.${type}.messageNoReason`;
    } else if (type === AdminNotificationType.ORDER_CANCELLED && args.reason === CUSTOMER_RETURN) {
      messageKey = `notification.${type}.messageCustomerReturn`;
    }
    return {
      title: this.i18n.t(`notification.${type}.title`, locale, args),
      message: this.i18n.t(messageKey, locale, args),
    };
  }

  localize(notification: AdminNotification, locale: Locale): AdminNotification {
    if (!this.i18n.has(`notification.${notification.type}.title`)) return notification;
    return { ...notification, ...this.render(notification.type, notification.data, locale) };
  }
}
