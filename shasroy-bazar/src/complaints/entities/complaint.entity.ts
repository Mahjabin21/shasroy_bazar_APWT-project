
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

import { User } from '../../users/entities/user.entity.js';
import { Merchant } from '../../merchants/entities/merchant.entity.js';
import { Administrator } from '../../administrator/entities/administrator.entity.js';

import type { Relation } from 'typeorm';

export enum ComplaintStatus {
  SUBMITTED = 'SUBMITTED',
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

@Entity('complaints')
@Index(['submittedByUser'])
@Index(['submittedByMerchant'])
export class Complaint {
  @PrimaryGeneratedColumn({ name: 'complaint_id' })
  complaintId: number;

  // Complaint category: PRODUCT, ORDER, PAYMENT, MERCHANT, OTHER
  @Column({ name: 'category', length: 50 })
  category: string;

  @Column({ name: 'subject', length: 200 })
  subject: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'evidence_url', type: 'text', nullable: true })
  evidenceUrl: string | null;

  // Optional related record, such as an order or product
 @Column({
  name: 'related_entity_type',
  type: 'varchar',
  length: 30,
  nullable: true,
})
relatedEntityType: string | null;

@Column({
  name: 'related_entity_id',
  type: 'int',
  nullable: true,
})
relatedEntityId: number | null;

  // Customer who submitted the complaint
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'submitted_by_user_id' })
  submittedByUser: Relation<User> | null;

  // Merchant who submitted the complaint, if applicable
  @ManyToOne(() => Merchant, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'submitted_by_merchant_id' })
  submittedByMerchant: Relation<Merchant> | null;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 30,
    default: ComplaintStatus.SUBMITTED,
  })
  status: ComplaintStatus;

  // Administrator handling the complaint
  @ManyToOne(() => Administrator, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_admin_id' })
  assignedAdmin: Relation<Administrator> | null;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes: string | null;

  @Column({ name: 'assigned_at', type: 'timestamp', nullable: true })
  assignedAt: Date | null;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'closed_at', type: 'timestamp', nullable: true })
  closedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}
