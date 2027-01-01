import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Donation } from './entities/donation.entity.js';
import { Product } from '../products/entities/product.entity.js';
import { ServiceZone } from '../service-zones/entities/service-zone.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { CreateDonationDto } from './dto/create-donation.dto.js';
import { AllocateDonationDto } from './dto/allocate-donation.dto.js';
import { RejectDonationDto } from './dto/reject-donation.dto.js';
import { NotificationService } from '../notification/notification.service.js';
import { User } from '../users/entities/user.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { MerchantZone } from '../merchant-zones/entities/merchant-zone.entity.js';
import { recordInventoryEvent } from '../inventory/inventory-audit.helper.js';
import { openStore } from '../common/open-store.js';
import { todayInDhaka } from '../common/today.js';
@Injectable()
export class DonationsService {
  constructor(
    @InjectRepository(Donation)
    private readonly donationRepo: Repository<Donation>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(ServiceZone)
    private readonly zoneRepo: Repository<ServiceZone>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly dataSource: DataSource,
    private readonly notificationService: NotificationService,
  ) {}

  // FR-39: check if the product can be donated
  async checkEligibility(donation: CreateDonationDto): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: {
        listingId: donation.listing_id,
      },
    });
    if (!product) {
      throw new NotFoundException(
        `Product with id ${donation.listing_id} not found`,
      );
    }
    if (product.listingStatus !== 'ACTIVE' || product.moderationStatus !== 'APPROVED') {
      throw new BadRequestException(
        'This product is not active, so it cannot be donated',
      );
    }
    if (new Date(product.expiryDate) < new Date()) {
      throw new BadRequestException(
        'This product is expired, so it cannot be donated',
      );
    }
    if (Number(product.quantityAvailable) < donation.quantity) {
      throw new BadRequestException('Not enough quantity available to donate');
    }

    const zone = await this.zoneRepo.findOne({
      where: {
        zoneId: donation.zone_id,
      },
    });
    if (!zone) {
      throw new NotFoundException(`Zone with id ${donation.zone_id} not found`);
    }

    // FR-39: the product's merchant must be approved and the product must be
    // available in the donation zone (merchant zone + listing zones, if any)
    const merchant = await this.dataSource
      .getRepository(Merchant)
      .findOne({ where: { merchantId: product.merchantId, ...openStore } });
    if (!merchant) {
      throw new BadRequestException('This product is not eligible for donation');
    }
    const servesZone = await this.dataSource
      .getRepository(MerchantZone)
      .findOne({ where: { merchantId: product.merchantId, zoneId: donation.zone_id } });
    const listingZones: Array<{ zone_id: number }> = await this.dataSource.query(
      'SELECT zone_id FROM listing_zone WHERE listing_id = $1',
      [product.listingId],
    );
    if (
      zone.zoneStatus !== 'active' ||
      !servesZone ||
      (listingZones.length > 0 &&
        !listingZones.some((z) => Number(z.zone_id) === donation.zone_id))
    ) {
      throw new BadRequestException(
        'This product is not available in the selected donation zone',
      );
    }
    return product;
  }

  // FR-36: user donation
  async userDonation(
    donation: CreateDonationDto,
    userId: number,
  ): Promise<Donation> {
    // FR-02 / FR-36: only eKYC-verified customers can donate
    const donor = await this.dataSource
      .getRepository(User)
      .findOne({ where: { userId } });
    if (!donor || donor.ekycStatus !== 'verified') {
      throw new ForbiddenException(
        'Complete eKYC verification before donating',
      );
    }

    await this.checkEligibility(donation);
    const newDonation = await this.donationRepo.create({
      quantity: donation.quantity,
      user: { userId: userId },
      listing: { listingId: donation.listing_id },
      zone: { zoneId: donation.zone_id },
    });
    const savedDonation = await this.donationRepo.save(newDonation);
    await this.notificationService.notifyAdmins(
      'NEW_DONATION',
      'New donation submitted',
      `A customer donation #${savedDonation.donation_id} was submitted.`,
    );
    return savedDonation;
  }

  // FR-37: merchant donation (transaction: save donation + reduce product stock)
  async merchantDonation(
    donation: CreateDonationDto,
    merchantId: number,
  ): Promise<Donation> {
    const product = await this.checkEligibility(donation);
    if (product.merchantId !== merchantId) {
      throw new ForbiddenException('You can only donate your own products');
    }

    const savedDonation = await this.dataSource.transaction(async (manager) => {
      // lock and re-check stock inside the transaction (no race)
      const locked = await manager.getRepository(Product).findOne({
        where: { listingId: donation.listing_id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked || Number(locked.quantityAvailable) < donation.quantity) {
        throw new BadRequestException('Not enough quantity available to donate');
      }
      locked.quantityAvailable = Number(locked.quantityAvailable) - donation.quantity;
      await manager.getRepository(Product).save(locked);
      const newDonation = manager.create(Donation, {
        quantity: donation.quantity,
        merchant: { merchantId: merchantId },
        listing: { listingId: donation.listing_id },
        zone: { zoneId: donation.zone_id },
      });
      const savedDonation = await manager.save(newDonation);

      // FR-18: audit the stock taken for the donation
      await recordInventoryEvent(
        manager,
        donation.listing_id,
        merchantId,
        -donation.quantity,
        'DONATION',
        `Donation #${savedDonation.donation_id}`,
      );
      return savedDonation;
    });
    await this.notificationService.notifyAdmins(
      'NEW_DONATION',
      'New donation submitted',
      `A merchant donation #${savedDonation.donation_id} was submitted.`,
    );
    return savedDonation;
  }

  // FR-38: donation listing (admin)
  async getAllDonations(): Promise<Donation[]> {
    return await this.donationRepo.find({
      order: { donation_id: 'DESC' },
      relations: {
        listing: true,
        zone: true,
        allocatedOrg: true,
        user: true,
        merchant: true,
      },
    });
  }

  async getDonationById(id: number): Promise<Donation> {
    const donation = await this.donationRepo.findOne({
      where: {
        donation_id: id,
      },
      relations: {
        listing: true,
        zone: true,
        allocatedOrg: true,
        user: true,
        merchant: true,
      },
    });
    if (!donation) {
      throw new NotFoundException(`Donation with id ${id} not found`);
    }
    return donation;
  }

  // FR-41: donation tracking (user sees own donations)
  async getUserDonations(userId: number): Promise<Donation[]> {
    return await this.donationRepo.find({
      where: {
        user: { userId: userId },
      },
      relations: {
        listing: true,
        allocatedOrg: true,
      },
    });
  }

  // FR-41: donation tracking (merchant sees own donations)
  async getMerchantDonations(merchantId: number): Promise<Donation[]> {
    return await this.donationRepo.find({
      where: {
        merchant: { merchantId: merchantId },
      },
      relations: {
        listing: true,
        allocatedOrg: true,
      },
    });
  }

  // Locks the donation and checks its status again, so two decisions sent at the
  // same moment go one by one and only the first one counts.
  private async lockDonation(
    manager: EntityManager,
    id: number,
    status: string,
    message: string,
  ) {
    const locked = await manager.getRepository(Donation).findOne({
      where: { donation_id: id },
      lock: { mode: 'pessimistic_write' },
    });
    if (locked?.donation_status !== status) {
      throw new BadRequestException(message);
    }
  }

  // FR-40: recipient allocation (admin)
  async allocateDonation(
    id: number,
    data: AllocateDonationDto,
  ): Promise<string> {
    const donation = await this.getDonationById(id);
    // FR-39: the food can expire while the donation is waiting
    if (donation.listing.expiryDate < todayInDhaka()) {
      throw new BadRequestException(
        'This food has expired, so it cannot be given to an organization. Reject the donation.',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await this.lockDonation(manager, id, 'pending', 'Only pending donations can be allocated');

      // locked too, so the organization cannot be deleted at the same moment
      const org = await manager.getRepository(Organization).findOne({
        where: { org_id: data.org_id },
        lock: { mode: 'pessimistic_read' },
      });
      if (!org) {
        throw new NotFoundException(
          `Organization with id ${data.org_id} not found`,
        );
      }
      if (org.organization_status !== 'verified') {
        throw new BadRequestException('Organization is not verified');
      }

      await manager.getRepository(Donation).update(id, {
        allocatedOrg: org,
        donation_status: 'allocated',
        allocated_at: new Date(),
      });
    });
    if (donation.user)
      await this.notificationService.notifyUser(
        donation.user.userId,
        'DONATION_ALLOCATED',
        'Donation allocated',
        `Your donation #${id} has been allocated to an organization.`,
      );
    if (donation.merchant)
      await this.notificationService.notifyMerchant(
        donation.merchant.merchantId,
        'DONATION_ALLOCATED',
        'Donation allocated',
        `Your donation #${id} has been allocated to an organization.`,
      );
    return `Donation ${id} allocated to organization ${data.org_id}`;
  }

  // FR-39: admin rejects a donation
  async rejectDonation(id: number, data: RejectDonationDto): Promise<string> {
    const donation = await this.getDonationById(id);
    await this.dataSource.transaction(async (manager) => {
      // the merchant's stock is given back only once (M05)
      await this.lockDonation(manager, id, 'pending', 'Only pending donations can be rejected');

      donation.donation_status = 'rejected';
      donation.rejection_reason = data.rejection_reason;
      await manager.getRepository(Donation).save(donation);

      // FR-39 / FR-18: stock taken from a merchant donation goes back to the listing
      if (donation.merchant && donation.listing) {
        const product = await manager.getRepository(Product).findOne({
          where: { listingId: donation.listing.listingId },
          lock: { mode: 'pessimistic_write' },
        });
        if (product) {
          product.quantityAvailable =
            Number(product.quantityAvailable) + Number(donation.quantity);
          await manager.getRepository(Product).save(product);
          await recordInventoryEvent(
            manager,
            product.listingId,
            product.merchantId,
            Number(donation.quantity),
            'DONATION_REJECTED',
            `Donation #${id}`,
          );
        }
      }
    });
    if (donation.user)
      await this.notificationService.notifyUser(
        donation.user.userId,
        'DONATION_REJECTED',
        'Donation rejected',
        `Your donation #${id} was rejected. Reason: ${data.rejection_reason}.`,
      );
    if (donation.merchant)
      await this.notificationService.notifyMerchant(
        donation.merchant.merchantId,
        'DONATION_REJECTED',
        'Donation rejected',
        `Your donation #${id} was rejected. Reason: ${data.rejection_reason}.`,
      );
    return `Donation ${id} rejected`;
  }

  // FR-41: admin marks donation as delivered
  async deliverDonation(id: number): Promise<string> {
    const donation = await this.getDonationById(id);
    await this.dataSource.transaction(async (manager) => {
      await this.lockDonation(manager, id, 'allocated', 'Only allocated donations can be marked as delivered');
      await manager.getRepository(Donation).update(id, { donation_status: 'delivered' });
    });
    if (donation.user)
      await this.notificationService.notifyUser(
        donation.user.userId,
        'DONATION_DELIVERED',
        'Donation delivered',
        `Your donation #${id} has been marked as delivered.`,
      );
    if (donation.merchant)
      await this.notificationService.notifyMerchant(
        donation.merchant.merchantId,
        'DONATION_DELIVERED',
        'Donation delivered',
        `Your donation #${id} has been marked as delivered.`,
      );
    return `Donation ${id} marked as delivered`;
  }
}
