import { Body, Controller, HttpCode, Post, Redirect } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

import { SslcommerzService } from './sslcommerz.service.js';

type GatewayBody = { tran_id?: string; val_id?: string };

// SSLCommerz calls these addresses itself, so there is no login token here.
// The service checks every payment with SSLCommerz before it changes an order.
@ApiExcludeController()
@Controller('payments/sslcommerz')
export class SslcommerzController {
  constructor(private readonly sslcommerzService: SslcommerzService) {}

  private page(orderId: number | null, end: string) {
    const frontend = process.env.FRONTEND_URL || 'http://localhost:3001';
    const path = orderId ? `/customer/orders/${orderId}${end}` : '/customer/orders';
    return { url: frontend + path, statusCode: 303 };
  }

  @Post('success')
  @Redirect()
  async success(@Body() body: GatewayBody) {
    const { result, orderId } = await this.sslcommerzService.confirmPayment(body?.tran_id, body?.val_id);
    return this.page(orderId, result === 'paid' ? '?paid=1' : `/pay?payment=${result}`);
  }

  @Post('fail')
  @Redirect()
  async fail(@Body() body: GatewayBody) {
    const { orderId } = await this.sslcommerzService.closePayment(body?.tran_id, 'Failed');
    return this.page(orderId, '/pay?payment=failed');
  }

  @Post('cancel')
  @Redirect()
  async cancel(@Body() body: GatewayBody) {
    const { orderId } = await this.sslcommerzService.closePayment(body?.tran_id, 'Cancelled');
    return this.page(orderId, '/pay?payment=cancelled');
  }

  // Works only when the backend has a public address (not on localhost)
  @Post('ipn')
  @HttpCode(200)
  async ipn(@Body() body: GatewayBody) {
    await this.sslcommerzService.confirmPayment(body?.tran_id, body?.val_id);
    return { message: 'Received' };
  }
}
