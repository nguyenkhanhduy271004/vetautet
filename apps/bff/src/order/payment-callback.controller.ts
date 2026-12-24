import { BadRequestException, Body, Controller, Get, HttpCode, Logger, Param, ParseEnumPipe, Post, Query, Redirect } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator.js';
import { JavaOrderClientService } from '../grpc/java-order-client.service.js';
import type { PaymentCallbackCode } from '../grpc/interfaces/order.interface.js';
import { PaymentLinksService } from './payment-links.service.js';

enum PaymentProvider {
  VNPAY = 'vnpay',
  MOMO = 'momo',
}

/** What VNPAY expects as the answer to each outcome; 00 and 02 end its retries. */
const VNPAY_ANSWERS: Record<PaymentCallbackCode, { RspCode: string; Message: string }> = {
  RECORDED: { RspCode: '00', Message: 'Confirm Success' },
  ALREADY_RECORDED: { RspCode: '02', Message: 'Order already confirmed' },
  NOT_FOUND: { RspCode: '01', Message: 'Order not found' },
  INVALID_AMOUNT: { RspCode: '04', Message: 'Invalid amount' },
  INVALID_SIGNATURE: { RspCode: '97', Message: 'Invalid signature' },
};

/**
 * Called by the payment providers and by browsers coming back from them, so there is no login here.
 * Nothing is trusted at this point: the order service checks the provider's signature and the amount.
 */
@Public()
@Controller('payments')
export class PaymentCallbackController {
  private readonly logger = new Logger(PaymentCallbackController.name);

  constructor(
    private readonly orders: JavaOrderClientService,
    private readonly links: PaymentLinksService,
  ) {}

  @Get('vnpay/ipn')
  async vnpayIpn(@Query() query: Record<string, unknown>) {
    try {
      const { code } = await this.orders.handlePaymentCallback(PaymentProvider.VNPAY, toStrings(query));
      return VNPAY_ANSWERS[code];
    } catch (error) {
      this.logger.error(`VNPAY IPN not processed: ${String(error)}`);
      return { RspCode: '99', Message: 'Unknown error' }; // VNPAY sends it again
    }
  }

  @Post('momo/ipn')
  @HttpCode(204)
  async momoIpn(@Body() body: Record<string, unknown>) {
    const { code } = await this.orders.handlePaymentCallback(PaymentProvider.MOMO, toStrings(body));
    if (code === 'INVALID_SIGNATURE') throw new BadRequestException();
  }

  /** The signed redirect also confirms the payment, which is what makes localhost work without an IPN. */
  @Get(':provider/return')
  @Redirect()
  async comeBack(
    @Param('provider', new ParseEnumPipe(PaymentProvider)) provider: PaymentProvider,
    @Query() query: Record<string, unknown>,
  ) {
    try {
      return { url: this.links.landingUrl(await this.orders.handlePaymentCallback(provider, toStrings(query))) };
    } catch (error) {
      this.logger.error(`${provider} return not processed: ${String(error)}`);
      return { url: this.links.landingUrl() };
    }
  }
}

function toStrings(params: Record<string, unknown> | undefined): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params ?? {})
      .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
      .map(([key, value]) => [key, String(value)]),
  );
}
