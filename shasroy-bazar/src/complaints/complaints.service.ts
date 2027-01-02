import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';

import { Administrator } from '../administrator/entities/administrator.entity.js';
import { Complaint, ComplaintStatus } from './entities/complaint.entity.js';
import { ComplaintHistory } from './entities/complaint-history.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Merchant } from '../merchants/entities/merchant.entity.js';
import { NotificationService } from '../notification/notification.service.js';
import { CreateComplaintDto } from './dto/create-complaint.dto.js';
import { UpdateComplaintStatusDto } from './dto/update-complaint-status.dto.js';

@Injectable()
export class ComplaintsService {
  constructor(
    @InjectRepository(Complaint)
    private readonly complaintRepository: Repository<Complaint>,

    @InjectRepository(ComplaintHistory)
    private readonly historyRepository: Repository<ComplaintHistory>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Merchant)
    private readonly merchantRepository: Repository<Merchant>,

    @InjectRepository(Administrator)
    private readonly administratorRepository: Repository<Administrator>,
    private readonly notificationService: NotificationService,
    private readonly dataSource: DataSource,
  ) {}

  // Locks the complaint, so two decisions sent at the same moment go one by one.
  // The row is locked alone first, because a lock cannot include the optional relations.
  private async lockComplaint(manager: EntityManager, complaintId: number) {
    const repository = manager.getRepository(Complaint);
    await repository.findOne({
      where: { complaintId },
      lock: { mode: 'pessimistic_write' },
    });
    const complaint = await repository.findOne({
      where: { complaintId },
      relations: { submittedByUser: true, submittedByMerchant: true, assignedAdmin: true },
    });
    if (!complaint) {
      throw new NotFoundException('Complaint not found.');
    }
    return complaint;
  }

  private async findAdministrator(adminId: number) {
    const admin = await this.administratorRepository.findOneBy({ adminId });
    if (!admin) {
      throw new NotFoundException('Administrator not found.');
    }
    return admin;
  }

  // Submit a complaint by a customer or merchant
  async createComplaint(
    dto: CreateComplaintDto,
    userId?: number,
    merchantId?: number,
  ) {
    if ((!userId && !merchantId) || (userId && merchantId)) {
      throw new BadRequestException(
        'Exactly one authenticated submitter is required.',
      );
    }

    if (dto.relatedEntityType && !dto.relatedEntityId) {
      throw new BadRequestException(
        'Related entity ID is required when a related entity type is provided.',
      );
    }

    if (!dto.relatedEntityType && dto.relatedEntityId) {
      throw new BadRequestException(
        'Related entity type is required when a related entity ID is provided.',
      );
    }

    const complaint = this.complaintRepository.create({
      category: dto.category,
      subject: dto.subject,
      description: dto.description,
      evidenceUrl: dto.evidenceUrl ?? null,
      relatedEntityType: dto.relatedEntityType ?? null,
      relatedEntityId: dto.relatedEntityId ?? null,
      status: ComplaintStatus.SUBMITTED,
      submittedByUser: userId
        ? await this.userRepository.findOneBy({ userId })
        : null,
      submittedByMerchant: merchantId
        ? await this.merchantRepository.findOneBy({ merchantId })
        : null,
    });

    if (userId && !complaint.submittedByUser) {
      throw new NotFoundException('User account not found.');
    }

    if (merchantId && !complaint.submittedByMerchant) {
      throw new NotFoundException('Merchant account not found.');
    }

    const savedComplaint = await this.complaintRepository.save(complaint);
    await this.notificationService.notifyAdmins(
      'NEW_COMPLAINT',
      'New complaint submitted',
      `Complaint #${savedComplaint.complaintId}: ${savedComplaint.subject}`,
    );

    await this.historyRepository.save(
      this.historyRepository.create({
        complaint: savedComplaint,
        admin: null,
        action: 'SUBMITTED',
        previousStatus: null,
        newStatus: ComplaintStatus.SUBMITTED,
        notes: 'Complaint submitted.',
      }),
    );

    return {
      message: 'Complaint submitted successfully.',
      data: {
        complaintId: savedComplaint.complaintId,
        category: savedComplaint.category,
        subject: savedComplaint.subject,
        description: savedComplaint.description,
        evidenceUrl: savedComplaint.evidenceUrl,
        relatedEntityType: savedComplaint.relatedEntityType,
        relatedEntityId: savedComplaint.relatedEntityId,
        submittedByUser: userId ? { userId } : null,
        submittedByMerchant: merchantId ? { merchantId } : null,
        status: savedComplaint.status,
        resolutionNotes: savedComplaint.resolutionNotes,
        assignedAt: savedComplaint.assignedAt,
        resolvedAt: savedComplaint.resolvedAt,
        closedAt: savedComplaint.closedAt,
        createdAt: savedComplaint.createdAt,
        updatedAt: savedComplaint.updatedAt,
      },
    };
  }

  // Customer or merchant: View own complaints
  async getMyComplaints(userId?: number, merchantId?: number) {
    if ((!userId && !merchantId) || (userId && merchantId)) {
      throw new BadRequestException(
        'Exactly one authenticated submitter is required.',
      );
    }

    const complaints = await this.complaintRepository.find({
      where: userId
        ? { submittedByUser: { userId } }
        : { submittedByMerchant: { merchantId: merchantId! } },
      order: {
        createdAt: 'DESC',
      },
    });

    return {
      message: 'Your complaints retrieved successfully.',
      data: complaints.map((complaint) => ({
        complaintId: complaint.complaintId,
        category: complaint.category,
        subject: complaint.subject,
        description: complaint.description,
        status: complaint.status,
        resolutionNotes: complaint.resolutionNotes,
        relatedEntityType: complaint.relatedEntityType,
        relatedEntityId: complaint.relatedEntityId,
        createdAt: complaint.createdAt,
        updatedAt: complaint.updatedAt,
        assignedAt: complaint.assignedAt,
        resolvedAt: complaint.resolvedAt,
        closedAt: complaint.closedAt,
      })),
    };
  }

  // Customer or merchant: View one of their own complaints
  async getMyComplaintById(
    complaintId: number,
    userId?: number,
    merchantId?: number,
  ) {
    if ((!userId && !merchantId) || (userId && merchantId)) {
      throw new BadRequestException(
        'Exactly one authenticated submitter is required.',
      );
    }

    const complaint = await this.complaintRepository.findOne({
      where: {
        complaintId,
        ...(userId
          ? { submittedByUser: { userId } }
          : { submittedByMerchant: { merchantId: merchantId! } }),
      },
    });

    if (!complaint) {
      throw new NotFoundException(
        'Complaint not found or you do not have permission to access it.',
      );
    }

    return {
      message: 'Complaint details retrieved successfully.',
      data: {
        complaintId: complaint.complaintId,
        category: complaint.category,
        subject: complaint.subject,
        description: complaint.description,
        evidenceUrl: complaint.evidenceUrl,
        status: complaint.status,
        resolutionNotes: complaint.resolutionNotes,
        relatedEntityType: complaint.relatedEntityType,
        relatedEntityId: complaint.relatedEntityId,
        createdAt: complaint.createdAt,
        updatedAt: complaint.updatedAt,
        assignedAt: complaint.assignedAt,
        resolvedAt: complaint.resolvedAt,
        closedAt: complaint.closedAt,
      },
    };
  }

  // Admin: View all complaints
  async getAllComplaints() {
    const complaints = await this.complaintRepository.find({
      relations: {
        submittedByUser: true,
        submittedByMerchant: true,
        assignedAdmin: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return {
      message: 'All complaints retrieved successfully.',
      data: complaints.map((complaint) => ({
        complaintId: complaint.complaintId,
        category: complaint.category,
        subject: complaint.subject,
        description: complaint.description,
        status: complaint.status,
        relatedEntityType: complaint.relatedEntityType,
        relatedEntityId: complaint.relatedEntityId,
        submittedByUserId: complaint.submittedByUser?.userId ?? null,
        submittedByMerchantId:
          complaint.submittedByMerchant?.merchantId ?? null,
        assignedAdminId: complaint.assignedAdmin?.adminId ?? null,
        createdAt: complaint.createdAt,
        updatedAt: complaint.updatedAt,
      })),
    };
  }

  // Admin: View individual complaint
  async getAdminComplaintById(complaintId: number) {
    const complaint = await this.complaintRepository.findOne({
      where: { complaintId },
      relations: {
        submittedByUser: true,
        submittedByMerchant: true,
        assignedAdmin: true,
      },
    });

    if (!complaint) {
      throw new NotFoundException('Complaint not found.');
    }

    return {
      message: 'Complaint details retrieved successfully.',
      data: {
        complaintId: complaint.complaintId,
        category: complaint.category,
        subject: complaint.subject,
        description: complaint.description,
        evidenceUrl: complaint.evidenceUrl,
        relatedEntityType: complaint.relatedEntityType,
        relatedEntityId: complaint.relatedEntityId,
        submittedByUserId: complaint.submittedByUser?.userId ?? null,
        submittedByMerchantId:
          complaint.submittedByMerchant?.merchantId ?? null,
        status: complaint.status,
        assignedAdminId: complaint.assignedAdmin?.adminId ?? null,
        resolutionNotes: complaint.resolutionNotes,
        createdAt: complaint.createdAt,
        updatedAt: complaint.updatedAt,
        assignedAt: complaint.assignedAt,
        resolvedAt: complaint.resolvedAt,
        closedAt: complaint.closedAt,
      },
    };
  }

  // Admin: Assign complaint to an administrator
  async assignComplaint(complaintId: number, adminId: number) {
    const admin = await this.findAdministrator(adminId);

    const savedComplaint = await this.dataSource.transaction(async (manager) => {
      const complaint = await this.lockComplaint(manager, complaintId);

      if (complaint.status !== ComplaintStatus.SUBMITTED) {
        throw new BadRequestException(
          'Only submitted complaints can be assigned.',
        );
      }

      const previousStatus = complaint.status;

      complaint.assignedAdmin = admin;
      complaint.assignedAt = new Date();
      complaint.status = ComplaintStatus.ASSIGNED;

      const saved = await manager.save(complaint);

      await manager.save(
        manager.create(ComplaintHistory, {
          complaint: saved,
          admin,
          action: 'ASSIGNED',
          previousStatus,
          newStatus: ComplaintStatus.ASSIGNED,
          notes: `Complaint assigned to administrator ${adminId}.`,
        }),
      );

      return saved;
    });

    if (savedComplaint.submittedByUser) {
      await this.notificationService.notifyUser(
        savedComplaint.submittedByUser.userId,
        'COMPLAINT_ASSIGNED',
        'Complaint assigned',
        `Your complaint #${complaintId} has been assigned for review.`,
      );
    }
    if (savedComplaint.submittedByMerchant) {
      await this.notificationService.notifyMerchant(
        savedComplaint.submittedByMerchant.merchantId,
        'COMPLAINT_ASSIGNED',
        'Complaint assigned',
        `Your complaint #${complaintId} has been assigned for review.`,
      );
    }

    return {
      message: 'Complaint assigned successfully.',
      data: {
        complaintId: savedComplaint.complaintId,
        assignedAdminId: adminId,
        status: savedComplaint.status,
        assignedAt: savedComplaint.assignedAt,
      },
    };
  }

  // Admin: Update complaint status
  async updateComplaintStatus(
    complaintId: number,
    adminId: number,
    dto: UpdateComplaintStatusDto,
  ) {
    const admin = await this.findAdministrator(adminId);
    const newStatus = dto.status;

    const allowedTransitions: Record<ComplaintStatus, ComplaintStatus[]> = {
      [ComplaintStatus.SUBMITTED]: [ComplaintStatus.ASSIGNED],
      [ComplaintStatus.ASSIGNED]: [ComplaintStatus.IN_PROGRESS],
      [ComplaintStatus.IN_PROGRESS]: [ComplaintStatus.RESOLVED],
      [ComplaintStatus.RESOLVED]: [ComplaintStatus.CLOSED],
      [ComplaintStatus.CLOSED]: [],
    };

    const { previousStatus, savedComplaint } = await this.dataSource.transaction(async (manager) => {
      const complaint = await this.lockComplaint(manager, complaintId);
      const previousStatus = complaint.status;

      if (!allowedTransitions[previousStatus].includes(newStatus)) {
        throw new BadRequestException(
          `Cannot change complaint status from ${previousStatus} to ${newStatus}.`,
        );
      }

      // An assigned complaint must have an administrator.
      if (newStatus === ComplaintStatus.IN_PROGRESS && !complaint.assignedAdmin) {
        throw new BadRequestException(
          'Complaint must be assigned before it can be moved to IN_PROGRESS.',
        );
      }

      complaint.status = newStatus;

      if (dto.resolutionNotes) {
        complaint.resolutionNotes = dto.resolutionNotes;
      }

      if (newStatus === ComplaintStatus.RESOLVED) {
        // FR-61: the customer must be able to read what was done
        if (!complaint.resolutionNotes) {
          throw new BadRequestException(
            'Write what was done before the complaint is resolved.',
          );
        }
        complaint.resolvedAt = new Date();
      }

      if (newStatus === ComplaintStatus.CLOSED) {
        complaint.closedAt = new Date();
      }

      const savedComplaint = await manager.save(complaint);

      await manager.save(
        manager.create(ComplaintHistory, {
          complaint: savedComplaint,
          admin,
          action: newStatus,
          previousStatus,
          newStatus,
          notes: dto.resolutionNotes ?? `Status changed to ${newStatus}.`,
        }),
      );

      return { previousStatus, savedComplaint };
    });

    if (savedComplaint.submittedByUser) {
      await this.notificationService.notifyUser(
        savedComplaint.submittedByUser.userId,
        'COMPLAINT_STATUS',
        'Complaint update',
        `Your complaint #${complaintId} status changed to ${newStatus}.`,
      );
    }
    if (savedComplaint.submittedByMerchant) {
      await this.notificationService.notifyMerchant(
        savedComplaint.submittedByMerchant.merchantId,
        'COMPLAINT_STATUS',
        'Complaint update',
        `Your complaint #${complaintId} status changed to ${newStatus}.`,
      );
    }

    return {
      message: 'Complaint status updated successfully.',
      data: {
        complaintId: savedComplaint.complaintId,
        previousStatus,
        status: savedComplaint.status,
        resolutionNotes: savedComplaint.resolutionNotes,
        resolvedAt: savedComplaint.resolvedAt,
        closedAt: savedComplaint.closedAt,
      },
    };
  }
}
