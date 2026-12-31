import {Entity,PrimaryGeneratedColumn,Column,Index,OneToOne,ManyToOne,JoinColumn} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Administrator } from '../../administrator/entities/administrator.entity.js';
import type { Relation } from 'typeorm';
import { Exclude } from 'class-transformer';

// Stores from before the separate merchant login have no PIN yet, and their number may be a customer number
@Index('UQ_merchants_store_number', ['contactPhone'], { unique: true, where: '"pin_hash" IS NOT NULL' })
@Entity('merchants')
export class Merchant {

  @PrimaryGeneratedColumn({ 
    name: 'merchant_id' 
})
  merchantId: number;

  @Column({ 
    name: 'business_name', 
    length: 150 
})
  businessName: string;

  @Column({ 
    name: 'business_category', 
    length: 100 
})
  businessCategory: string;

  @Column({ 
    name: 'contact_person', 
    length: 100 
})
  contactPerson: string;

  @Column({ 
    name: 'contact_phone',
     length: 15 
})
  contactPhone: string;

  // Merchant login: contactPhone and this PIN. "select: false" keeps these three out of every normal query and response
  @Column({
    name: 'pin_hash',
    type: 'varchar',
    nullable: true,
    select: false,
  })
  pinHash: string | null;

  @Column({
    name: 'failed_login_attempts',
    type: 'int',
    default: 0,
    select: false,
  })
  failedLoginAttempts: number;

  @Column({
    name: 'locked_until',
    type: 'timestamptz',
    nullable: true,
    select: false,
  })
  lockedUntil: Date | null;

  // Logins from before this moment no longer work
  @Exclude({ toPlainOnly: true })
  @Column({
    name: 'pin_changed_at',
    type: 'timestamptz',
    nullable: true,
  })
  pinChangedAt: Date | null;

  @Column({ 
    name: 'trade_license_ref', 
    type: 'varchar', 
    nullable: true 
})
  tradeLicenseRef: string | null;

  @Column({ 
    default: 'pending' 
})
  status: string;

  // Reactivating must not approve a store that was rejected before it was deactivated
  @Exclude({ toPlainOnly: true })
  @Column({
    name: 'status_before_deactivation',
    type: 'varchar',
    nullable: true,
  })
  statusBeforeDeactivation: string | null;

  @Column({ 
    name: 'review_reason', 
    type: 'text', nullable: true 
})
  reviewReason: string | null;

  @Column({ 
    name: 'reviewed_at', 
    type: 'timestamp', 
    nullable: true 
})
  reviewedAt: Date | null;

  // FR-43: pickup location and collection instructions shown to customers
  @Column({
    name: 'pickup_address',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  pickupAddress: string | null;

  @Column({
    name: 'pickup_instructions',
    type: 'text',
    nullable: true,
  })
  pickupInstructions: string | null;

  @OneToOne(() => User, { 
    nullable: false 
})
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @ManyToOne(() => Administrator, { 
    nullable: true 
})
  @JoinColumn({ 
    name: 'reviewed_by_admin_id' 
})
  reviewedByAdmin: Relation<Administrator> | null;
}
