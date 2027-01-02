
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';

import { Organization } from './entities/organization.entity.js';
import { Administrator } from '../administrator/entities/administrator.entity.js';
import { User } from '../users/entities/user.entity.js';

import { CreateOrganizationDto } from './dto/create-organization.dto.js';
import { UpdateOrganizationDto } from './dto/update-organization.dto.js';
import { Notification } from '../notification/entities/notification.entity.js';
import { Donation } from '../donations/entities/donation.entity.js';
import { Advertisement } from '../advertisements/entities/advertisement.entity.js';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,

    @InjectRepository(Administrator)
    private readonly adminRepo: Repository<Administrator>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    private readonly dataSource: DataSource,
  ) {}

  // Locks the organization, so two decisions sent at the same moment go one by one.
  private async lockOrganization(manager: EntityManager, id: number) {
    const organization = await manager.getRepository(Organization).findOne({
      where: { org_id: id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!organization) {
      throw new NotFoundException(`Organization with id ${id} not found`);
    }
    return organization;
  }

  private async findAdministrator(adminId: number) {
    const administrator = await this.adminRepo.findOne({ where: { adminId } });
    if (!administrator) {
      throw new NotFoundException(`Administrator with id ${adminId} not found`);
    }
    return administrator;
  }

  // FR-55: one decision for one application
  private async decide(id: number, adminId: number, change: Partial<Organization>) {
    const administrator = await this.findAdministrator(adminId);
    return this.dataSource.transaction(async (manager) => {
      const organization = await this.lockOrganization(manager, id);
      if (organization.organization_status !== 'pending') {
        throw new ConflictException(
          `Organization is already ${organization.organization_status}`,
        );
      }
      Object.assign(organization, change, { verifiedByAdmin: administrator });
      return manager.getRepository(Organization).save(organization);
    });
  }

  // CREATE ORGANIZATION APPLICATION BY USER
  async createOrganization(
    org: CreateOrganizationDto,
    userId: number,
  ) {
    const user = await this.userRepo.findOne({
      where: { userId },
    });

    if (!user || user.accountStatus !== 'active') {
      throw new NotFoundException('Active user account not found');
    }

    const existingOrganization = await this.orgRepo.findOne({
      where: {
        user: { userId },
      },
    });

    if (existingOrganization) {
      throw new ConflictException(
        'You have already submitted an organization application',
      );
    }

    const newOrg = this.orgRepo.create({
      org_name: org.org_name,
      contact_person: org.contact_person,
      contact_phone: org.contact_phone,
      organization_status: 'pending',
      user,
    });

    const savedOrg = await this.orgRepo.save(newOrg);

    // Return only necessary information to the User
    return {
      message: 'Organization registration submitted successfully',

      organization: {
        org_id: savedOrg.org_id,
        org_name: savedOrg.org_name,
        contact_person: savedOrg.contact_person,
        contact_phone: savedOrg.contact_phone,
        organization_status: savedOrg.organization_status,
        verified_at: savedOrg.verified_at,

        user: {
          userId: user.userId,
          fullName: user.fullName,
          mobileNumber: user.mobileNumber,
        },
      },
    };
  }
// GET ALL ORGANIZATIONS
async getAllOrganizations(): Promise<Organization[]> {
  return await this.orgRepo.find({
    // the one that waits longest comes first
    order: { org_id: 'ASC' },
    relations: {
      user: true,
      verifiedByAdmin: true,
    },
    select: {
      org_id: true,
      org_name: true,
      contact_person: true,
      contact_phone: true,
      organization_status: true,
      verified_at: true,
      rejection_reason: true,

      user: {
        userId: true,
        fullName: true,
        mobileNumber: true,
        dateOfBirth: true,
        role: true,
        registrationStatus: true,
        ekycStatus: true,
        accountStatus: true,
        termsConsent: true,
        createdAt: true,
      },

      verifiedByAdmin: {
        adminId: true,
        fullName: true,
        email: true,
        roleTier: true,
        adminStatus: true,
      },
    },
  });
}

  // GET ORGANIZATION BY ID
  async getOrganizationById(id: number): Promise<Organization> {
    const org = await this.orgRepo.findOne({
      where: { org_id: id },
      relations: {
        user: true,
        verifiedByAdmin: true,
      },
    });

    if (!org) {
      throw new NotFoundException(
        `Organization with id ${id} not found`,
      );
    }

    return org;
  }

  // UPDATE ORGANIZATION
  async updateOrganization(
    id: number,
    org: UpdateOrganizationDto,
  ): Promise<string> {
    const existingOrg = await this.orgRepo.findOne({
      where: { org_id: id },
    });

    if (!existingOrg) {
      throw new NotFoundException(
        `Organization with id ${id} not found`,
      );
    }

    Object.assign(existingOrg, org);

    await this.orgRepo.save(existingOrg);

    return `Organization updated with id ${id}`;
  }

  // VERIFY ORGANIZATION BY ADMINISTRATOR
  async verifyOrganization(
    id: number,
    adminId: number,
  ): Promise<string> {
    const organization = await this.decide(id, adminId, {
      organization_status: 'verified',
      verified_at: new Date(),
    });
    await this.notifyOwner(organization, 'ORGANIZATION_VERIFIED', 'Organization verified',
      `Your organization "${organization.org_name}" has been verified.`);

    return `Organization verified successfully with id ${id}`;
  }

  // Send an in-app notification to the organization owner
  private async notifyOwner(organization: Organization, type: string, title: string, message: string) {
    const withOwner = await this.orgRepo.findOne({
      where: { org_id: organization.org_id },
      relations: { user: true },
    });
    if (!withOwner?.user) return;
    const repo = this.orgRepo.manager.getRepository(Notification);
    await repo.save(repo.create({ type, title, message, user: { userId: withOwner.user.userId } as User }));
  }

  // FR-54: an applicant views the status of their own organization
  async getMyOrganization(userId: number) {
    const organization = await this.orgRepo.findOne({
      where: { user: { userId } },
    });
    if (!organization) {
      throw new NotFoundException('You have not registered an organization');
    }
    return organization;
  }

  // FR-55: administrator rejects an application with a reason
  async rejectOrganization(id: number, adminId: number, reason: string): Promise<string> {
    const organization = await this.decide(id, adminId, {
      organization_status: 'rejected',
      rejection_reason: reason,
    });
    await this.notifyOwner(organization, 'ORGANIZATION_REJECTED', 'Organization rejected',
      `Your organization "${organization.org_name}" was rejected. Reason: ${reason}`);
    return `Organization rejected with id ${id}`;
  }

  // DELETE ORGANIZATION
  async deleteOrganization(id: number): Promise<string> {
    await this.dataSource.transaction(async (manager) => {
      await this.lockOrganization(manager, id);

      // its donations and advertisements are records that must stay
      const isUsed =
        (await manager.getRepository(Donation).exists({ where: { allocatedOrg: { org_id: id } } })) ||
        (await manager.getRepository(Advertisement).exists({ where: { organization: { org_id: id } } }));
      if (isUsed) {
        throw new ConflictException(
          'This organization has donations or advertisements, so it cannot be deleted.',
        );
      }

      await manager.getRepository(Organization).delete(id);
    });

    return `Organization deleted with id ${id}`;
  }
}
