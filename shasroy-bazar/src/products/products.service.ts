import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';
import { ExpirySetting } from '../expiry/entities/expiry-setting.entity.js';
import { User } from '../users/entities/user.entity.js';
import { PricingService } from '../pricing/pricing.service.js';
import { recordInventoryEvent } from '../inventory/inventory-audit.helper.js';
import { SearchProductsDto } from './dto/search-products.dto.js';
import { ServiceZone } from '../service-zones/entities/service-zone.entity.js';

import {
  Product,
  ProductListingStatus,
  ProductModerationStatus,
} from './entities/product.entity.js';

import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { OPEN_STORE } from '../common/open-store.js';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(MerchantZone)
    private readonly merchantZoneRepository: Repository<MerchantZone>,

    @InjectRepository(ServiceZone)
    private readonly zoneRepository: Repository<ServiceZone>,

    @InjectRepository(ExpirySetting)
    private readonly expirySettingRepository: Repository<ExpirySetting>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly pricingService: PricingService,

    private readonly dataSource: DataSource,
  ) {}

  // FR-20 / BR-04: configured expiry threshold (default 7 days)
  private async getThresholdDays(): Promise<number> {
    const setting = await this.expirySettingRepository.findOne({
      where: { settingId: 1 },
    });
    return setting?.thresholdDays ?? 7;
  }

  // Whole days between today (local date) and the given YYYY-MM-DD date
  private daysUntil(dateOnly: string): number {
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(`${dateOnly.slice(0, 10)}T00:00:00Z`).getTime();
    return Math.round((target - today) / (24 * 60 * 60 * 1000));
  }

  // FR-20 / BR-04: a listing inside the expiry threshold cannot be published
  private async checkOutsideThreshold(expiryDate: string) {
    const threshold = await this.getThresholdDays();
    if (this.daysUntil(expiryDate) <= threshold) {
      throw new BadRequestException(
        `Products with ${threshold} days or less before expiry cannot be listed.`,
      );
    }
  }

  // FR-09: zones for a new listing must be active zones assigned to the merchant
  private async resolveListingZones(merchantId: number, zoneIds?: number[]) {
    const assignments = await this.merchantZoneRepository.find({
      where: { merchantId },
    });
    const assignedIds = assignments.map((a) => a.zoneId);
    const activeZones = assignedIds.length
      ? await this.zoneRepository.find({
          where: { zoneId: In(assignedIds), zoneStatus: 'active' },
        })
      : [];

    if (activeZones.length === 0) {
      throw new BadRequestException(
        'A listing needs at least one active service zone. Ask an administrator to assign your business to a zone.',
      );
    }

    if (!zoneIds) {
      return activeZones;
    }

    const selected = activeZones.filter((z) => zoneIds.includes(z.zoneId));
    if (selected.length !== new Set(zoneIds).size) {
      throw new BadRequestException(
        'Listings can only be offered in active zones assigned to your business.',
      );
    }
    return selected;
  }

  // FR-06 / FR-07: the zone a customer is currently shopping in
  private async getCustomerZoneId(userId: number): Promise<number> {
    const user = await this.userRepository.findOne({
      where: { userId },
      relations: { selectedZone: true },
    });
    if (!user?.selectedZone || user.selectedZone.zoneStatus !== 'active') {
      throw new BadRequestException(
        'Please select an active service zone before browsing products.',
      );
    }
    return user.selectedZone.zoneId;
  }

  // CREATE PRODUCT
  async create(merchantId: number, createProductDto: CreateProductDto) {
    const expiry = new Date(createProductDto.expiryDate);

    if (Number.isNaN(expiry.getTime())) {
      throw new BadRequestException('Invalid expiry date.');
    }

    const expiryDate = createProductDto.expiryDate.slice(0, 10);

    const now = new Date();
    const today =
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    if (expiryDate < today) {
      throw new BadRequestException(
        'Cannot list a product that has already expired.',
      );
    }

    // FR-20 / BR-04: block listings already inside the expiry threshold
    await this.checkOutsideThreshold(expiryDate);

    // FR-09: zones where the listing is offered
    const zones = await this.resolveListingZones(
      merchantId,
      createProductDto.zoneIds,
    );

    const mrp = createProductDto.mrp ?? null;
    const mrpPhotoUrl = createProductDto.mrpPhotoUrl ?? null;
    if ((mrp === null) !== (mrpPhotoUrl === null)) {
      throw new BadRequestException('Send the price printed on the pack (MRP) together with a photo of it.');
    }

    const product = this.productRepository.create({
      productName: createProductDto.productName,
      category: createProductDto.category,
      description: createProductDto.description ?? null,
      quantityAvailable: createProductDto.quantityAvailable,
      unit: createProductDto.unit,
      productPhotoUrl: createProductDto.productPhotoUrl ?? null,
      expiryDate: createProductDto.expiryDate,
      expiryPhotoUrl: createProductDto.expiryPhotoUrl,
      merchantId,
      merchantOriginalPrice: createProductDto.merchantOriginalPrice,
      mrp,
      mrpPhotoUrl,
      systemPrice: null,
      listingStatus: ProductListingStatus.ACTIVE,
      moderationStatus: ProductModerationStatus.PENDING,
      reviewReason: null,
      reviewedAt: null,
      reviewedByAdmin: null,
      zones,
    });

    // FR-23..26: the system calculates the price (merchant price is informational).
    // No price found: the listing is saved on hold, without a price.
    return this.dataSource.transaction(async (manager) => {
      await this.pricingService.waitForPriceChanges(manager);
      const price = await this.pricingService.calculateListingPrice({
        category: product.category,
        productName: product.productName,
        unit: product.unit,
        mrp,
      }, manager);

      product.systemPrice = price?.systemPrice ?? null;
      const saved = await manager.getRepository(Product).save(product);
      if (price) {
        await this.pricingService.recordCalculation({ listingId: saved.listingId }, price, manager);
      }
      return saved;
    });
  }

  // FR-30 and FR-31: Search and filter active products available in a zone.
  async findAll(
    filters: SearchProductsDto = {},
    requester?: { role: string; userId?: number },
  ) {
    // FR-06 / FR-07: customers only see their selected zone
    if (requester?.role === 'user' && requester.userId) {
      filters.zoneId = await this.getCustomerZoneId(requester.userId);
    }

    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;

    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice > filters.maxPrice
    ) {
      throw new BadRequestException(
        'minPrice cannot be greater than maxPrice.',
      );
    }

    if (filters.expiryBefore) {
      const expiryDate = new Date(filters.expiryBefore);
      if (Number.isNaN(expiryDate.getTime())) {
        throw new BadRequestException('expiryBefore must be a valid date.');
      }
    }

    const query = this.productRepository
      .createQueryBuilder('product')
      .innerJoin('product.merchant', 'merchant')
      .where('product.listingStatus = :status', {
        status: ProductListingStatus.ACTIVE,
      })
      .andWhere('product.moderationStatus = :moderationStatus', {
          moderationStatus: ProductModerationStatus.APPROVED,
      })
      .andWhere(OPEN_STORE)
      .andWhere('product.quantityAvailable > 0')
      .andWhere('product.expiryDate >= CURRENT_DATE');

    if (filters.q?.trim()) {
      query.andWhere(
        '(LOWER(product.productName) LIKE LOWER(:search) OR LOWER(product.description) LIKE LOWER(:search))',
        // % and _ mean "anything" in LIKE, so they are searched as normal characters
        { search: `%${filters.q.trim().replace(/[\\%_]/g, '\\$&')}%` },
      );
    }

    if (filters.category?.trim()) {
      query.andWhere('LOWER(product.category) = LOWER(:category)', {
        category: filters.category.trim(),
      });
    }

    if (filters.zoneId !== undefined) {
      query
        .innerJoin(
          'merchant_zone',
          'merchantZone',
          'merchantZone.merchant_id = product.merchant_id',
        )
        .innerJoin(
          ServiceZone,
          'serviceZone',
          'serviceZone.zone_id = merchantZone.zone_id',
        )
        .andWhere('merchantZone.zone_id = :zoneId', {
          zoneId: filters.zoneId,
        })
        .andWhere('serviceZone.zoneStatus = :activeZoneStatus', {
          activeZoneStatus: 'active',
        })
        // FR-09: if the listing has its own zones, it must include this zone
        .andWhere(
          '(NOT EXISTS (SELECT 1 FROM listing_zone lz WHERE lz.listing_id = product.listing_id) ' +
            'OR EXISTS (SELECT 1 FROM listing_zone lz2 WHERE lz2.listing_id = product.listing_id AND lz2.zone_id = :zoneId))',
          { zoneId: filters.zoneId },
        );
    }

    if (filters.minPrice !== undefined) {
      query.andWhere('CAST(product.systemPrice AS DECIMAL) >= :minPrice', {
        minPrice: filters.minPrice,
      });
    }

    if (filters.maxPrice !== undefined) {
      query.andWhere('CAST(product.systemPrice AS DECIMAL) <= :maxPrice', {
        maxPrice: filters.maxPrice,
      });
    }

    if (filters.expiryBefore) {
      query.andWhere('product.expiryDate <= :expiryBefore', {
        expiryBefore: filters.expiryBefore,
      });
    }

    const sortColumns = {
      price: 'product.systemPrice',
      expiryDate: 'product.expiryDate',
      createdAt: 'product.createdAt',
      productName: 'product.productName',
    } as const;
    const sortColumn = filters.sortBy
      ? sortColumns[filters.sortBy]
      : 'product.createdAt';
    const sortOrder = (filters.sortOrder ?? 'DESC').toUpperCase() as
      | 'ASC'
      | 'DESC';

    const [items, total] = await query
      .distinct(true)
      .orderBy(sortColumn, sortOrder)
      // same price or date: the id decides, so no product is repeated or missing on the next page
      .addOrderBy('product.listingId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      appliedFilters: {
        q: filters.q ?? null,
        category: filters.category ?? null,
        zoneId: filters.zoneId ?? null,
        minPrice: filters.minPrice ?? null,
        maxPrice: filters.maxPrice ?? null,
        expiryBefore: filters.expiryBefore ?? null,
        sortBy: filters.sortBy ?? 'createdAt',
        sortOrder,
      },
    };
  }

  // GET PRODUCTS OF A PARTICULAR MERCHANT
  async findByMerchant(merchantId: number) {
    return this.productRepository.find({
      where: { merchantId },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  // GET ONE PRODUCT
  async findOne(
    listingId: number,
    requester?: { role: string; userId?: number; merchantId?: number },
  ) {
    const product = await this.productRepository.findOne({
      where: { listingId },
    });

    if (!product) {
      throw new NotFoundException('Product listing not found.');
    }

    // A store sees only its own listings here, never the unapproved ones of another store
    if (requester?.role === 'merchant' && product.merchantId !== requester.merchantId) {
      throw new NotFoundException('Product listing not found.');
    }

    // FR-07 / FR-17: customers only reach approved, active listings that are
    // available in their selected zone (also for direct links)
    if (requester?.role === 'user' && requester.userId) {
      const zoneId = await this.getCustomerZoneId(requester.userId);
      const visible = await this.productRepository
          .createQueryBuilder('product')
          .innerJoin('product.merchant', 'merchant')
          .innerJoin('merchant_zone', 'mz', 'mz.merchant_id = product.merchant_id AND mz.zone_id = :zoneId', { zoneId })
          .where('product.listingId = :listingId', { listingId })
          .andWhere('product.listingStatus = :status', { status: ProductListingStatus.ACTIVE })
          .andWhere('product.moderationStatus = :mod', { mod: ProductModerationStatus.APPROVED })
          .andWhere(OPEN_STORE)
          .andWhere('product.expiryDate >= CURRENT_DATE')
          .andWhere(
            '(NOT EXISTS (SELECT 1 FROM listing_zone lz WHERE lz.listing_id = product.listing_id) ' +
              'OR EXISTS (SELECT 1 FROM listing_zone lz2 WHERE lz2.listing_id = product.listing_id AND lz2.zone_id = :zoneId))',
            { zoneId },
          )
          .getCount();
      if (!visible) {
        throw new NotFoundException('Product listing not found.');
      }
    }

    return product;
  }

  // Locked until the transaction ends, so an order, a stock change or the expiry check
  // at the same moment is never overwritten with old values
  private async findOwnListing(manager: EntityManager, listingId: number, merchantId: number) {
    const product = await manager.getRepository(Product).findOne({
      where: { listingId, merchantId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!product) {
      throw new NotFoundException(
        'Product listing not found or does not belong to this merchant.',
      );
    }

    return product;
  }

  // UPDATE PRODUCT
  async update(
    listingId: number,
    merchantId: number,
    updateProductDto: UpdateProductDto,
  ) {
    return this.dataSource.transaction((manager) =>
      this.updateLocked(manager, listingId, merchantId, updateProductDto),
    );
  }

  private async updateLocked(
    manager: EntityManager,
    listingId: number,
    merchantId: number,
    updateProductDto: UpdateProductDto,
  ) {
    const product = await this.findOwnListing(manager, listingId, merchantId);

    if (product.listingStatus === ProductListingStatus.REMOVED) {
      throw new BadRequestException(
        'Removed listings cannot be updated.',
      );
    }

    if (updateProductDto.expiryDate) {
      const expiry = new Date(updateProductDto.expiryDate);

      if (Number.isNaN(expiry.getTime())) {
        throw new BadRequestException('Invalid expiry date.');
      }

      const expiryDate = updateProductDto.expiryDate.slice(0, 10);

      const now = new Date();
      const today =
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      if (expiryDate < today) {
        throw new BadRequestException(
          'Expiry date cannot be in the past.',
        );
      }

      // FR-20 / BR-04
      await this.checkOutsideThreshold(expiryDate);
    }

    // Update only permitted fields
    if (updateProductDto.description !== undefined) {
      product.description = updateProductDto.description;
    }

    if (updateProductDto.quantityAvailable !== undefined) {
      // FR-18: every stock change is in the stock history
      const change = updateProductDto.quantityAvailable - Number(product.quantityAvailable);
      if (change !== 0) {
        await recordInventoryEvent(manager, listingId, merchantId, change, 'CORRECTION', 'Changed in the product form');
      }
      product.quantityAvailable = updateProductDto.quantityAvailable;
    }

    if (updateProductDto.productPhotoUrl !== undefined) {
      product.productPhotoUrl = updateProductDto.productPhotoUrl;
    }

    if (updateProductDto.expiryDate !== undefined) {
      product.expiryDate = updateProductDto.expiryDate;
    }

    if (updateProductDto.expiryPhotoUrl !== undefined) {
      product.expiryPhotoUrl = updateProductDto.expiryPhotoUrl;
    }


    // Any merchant edit requires fresh admin approval.
    product.moderationStatus = ProductModerationStatus.PENDING;
    product.reviewReason = null;
    product.reviewedAt = null;
    product.reviewedByAdmin = null;

    return manager.getRepository(Product).save(product);
  }

  // DELETE PRODUCT (SOFT REMOVAL)
  async remove(listingId: number, merchantId: number) {
    return this.dataSource.transaction(async (manager) => {
      const product = await this.findOwnListing(manager, listingId, merchantId);

      product.listingStatus = ProductListingStatus.REMOVED;

      return manager.getRepository(Product).save(product);
    });
  }
}