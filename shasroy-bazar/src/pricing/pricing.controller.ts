import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { PricingService } from './pricing.service.js';
import { CreateMarketPriceDto } from './dto/create-market-price.dto.js';
import { ImportPriceListDto } from './dto/import-price-list.dto.js';
import { CreateDiscountRuleDto } from './dto/create-discount-rule.dto.js';

// FR-23 / FR-24 / FR-26: administrator pricing configuration
@ApiTags('Pricing')
@ApiBearerAuth('JWT-auth')
@Controller('pricing')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Post('market-prices')
  addMarketPrice(@Req() req: any, @Body() dto: CreateMarketPriceDto) {
    return this.pricingService.addMarketPrice(dto, req.user.adminId);
  }

  // D-05: price list made from the TCB daily report
  @Post('market-prices/import')
  importPriceList(@Req() req: any, @Body() dto: ImportPriceListDto) {
    return this.pricingService.importPriceList(dto, req.user.adminId);
  }

  @Get('market-prices')
  listMarketPrices() {
    return this.pricingService.listMarketPrices();
  }

  @Post('discount-rules')
  addDiscountRule(@Req() req: any, @Body() dto: CreateDiscountRuleDto) {
    return this.pricingService.addDiscountRule(dto, req.user.adminId);
  }

  @Get('discount-rules')
  listDiscountRules() {
    return this.pricingService.listDiscountRules();
  }

  @Get('calculations/listing/:listingId')
  getCalculations(@Param('listingId', ParseIntPipe) listingId: number) {
    return this.pricingService.getCalculations(listingId);
  }
}
