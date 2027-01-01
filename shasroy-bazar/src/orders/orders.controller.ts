
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OrdersService } from './orders.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { ConfirmPickupDto } from './dto/confirm-pickup.dto.js';
import { hidePickupCodes } from './order-helpers.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { PickupCodeGuard } from './pickup-code.guard.js';

@ApiTags('Orders')
@ApiBearerAuth('JWT-auth')
@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // The customer is taken from the login token, never from the request body.
  @ApiBody({
    schema: {
      example: {
        zone_id: 2,
        items: [
          {
            listing_id: 3,
            quantity: 2,
          },
        ],
      },
    },
  })
  @Post('place-order')
  @Roles('user')
  @ApiOperation({ summary: 'Place an order and reserve product stock (user)' })
  placeOrder(@Req() req: any, @Body() dto: CreateOrderDto) {
    return this.ordersService.placeOrder(req.user.userId, dto);
  }

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'List all orders (admin)' })
  async getAllOrders() {
    return hidePickupCodes(await this.ordersService.getAllOrders());
  }

  @Get('my')
  @Roles('user')
  @ApiOperation({ summary: 'List my orders (user)' })
  getMyOrders(@Req() req: any) {
    return this.ordersService.getOrdersByUser(req.user.userId);
  }

  @Get('user/:userId')
  @Roles('admin')
  @ApiOperation({ summary: 'List orders of one user (admin)' })
  async getOrdersByUser(@Param('userId', ParseIntPipe) userId: number) {
    return hidePickupCodes(await this.ordersService.getOrdersByUser(userId));
  }

  @ApiBody({
    schema: {
      example: {
        order_status: 'Preparing',
      },
    },
  })
  @Patch('update-status/:id')
  @Roles('merchant')
  @ApiOperation({ summary: 'Update order status (merchant)' })
  updateOrderStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
    @Req() req: any,
  ) {
    return this.ordersService.updateOrderStatus(id, dto, req.user.merchantId);
  }

  // FR-32 / FR-45: merchant sees orders for its own products
  @Get('merchant/my')
  @Roles('merchant')
  @ApiOperation({ summary: 'List orders for my products (merchant)' })
  getMerchantOrders(@Req() req: any) {
    return this.ordersService.getMerchantOrders(req.user.merchantId);
  }

  // FR-46: release expired unpaid reservations now (also runs every 5 minutes)
  @Post('release-expired-reservations')
  @Roles('admin')
  @ApiOperation({ summary: 'Cancel expired unpaid reservations and release stock (admin)' })
  releaseExpiredReservations() {
    return this.ordersService.releaseExpiredReservations();
  }

  // FR-43: pickup location, instructions and code
  @Get(':id/pickup-info')
  @Roles('user')
  @ApiOperation({ summary: 'Pickup location, instructions and code (order owner)' })
  getPickupInfo(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.ordersService.getPickupInfo(id, req.user.userId);
  }

  // FR-44: 5 tries for one order in 10 minutes, so the code cannot be guessed
  @Post(':id/confirm-pickup')
  @Roles('merchant')
  @UseGuards(PickupCodeGuard)
  @Throttle({ default: { ttl: 10 * 60 * 1000, limit: 5 } })
  @ApiOperation({
    summary: 'Confirm customer collection using the pickup code (merchant)',
  })
  confirmPickup(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
    @Body() dto: ConfirmPickupDto,
  ) {
    return this.ordersService.confirmPickup(id, req.user.merchantId, dto);
  }

  @Get(':id')
  @Roles('user', 'admin')
  @ApiOperation({ summary: 'Get one order (owner or admin)' })
  async getOrderById(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    const order = await this.ordersService.getOrderById(id, req.user);
    return req.user.role === 'admin' ? hidePickupCodes([order])[0] : order;
  }
}
