import { Exclude } from 'class-transformer';
import { Column, Entity, PrimaryGeneratedColumn,OneToOne} from 'typeorm';
import { EkycVerification } from '../../ekyc/entities/ekyc-verification.entity.js';
import { ManyToOne, JoinColumn } from 'typeorm';
import { ServiceZone } from '../../service-zones/entities/service-zone.entity.js';
import type { Relation } from 'typeorm';

@Entity('users')
export class User {
@PrimaryGeneratedColumn({
        name: 'user_id' 
    })
  userId: number;

  @Column({ 
    name: 'full_name' 
})
  fullName: string;

  @Column({ 
    name: 'mobile_number', 
    unique: true 
})
  mobileNumber: string;

  // Verified with a code at registration. Empty for accounts made before this was added
  @Column({
    type: 'varchar',
    length: 120,
    unique: true,
    nullable: true,
  })
  email: string | null;

  @Column({ 
    name: 'date_of_birth', 
    type: 'date' 
})
  dateOfBirth: Date;

  // Never sent in API responses
  @Exclude({ toPlainOnly: true })
  @Column({ 
    name: 'pin_hash' 
})
  pinHash: string;

  @Column({ 
    default: 'user' 
})
  role: string;

  @Column({ 
    name: 'registration_status', 
    default: 'pending' 
})
  registrationStatus: string;

  @Column({ 
    name: 'ekyc_status', 
    default: 'pending' 
})
  ekycStatus: string;

  @Column({ 
    name: 'account_status', default: 'active' 
})
  accountStatus: string;

  @Column({ 
    name: 'terms_consent', 
    default: false 
})
  termsConsent: boolean;

  @Column({
    name: 'created_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  // FR-05: failed login counter and temporary lock (added by FR audit)
  @Column({
    name: 'failed_login_attempts',
    type: 'int',
    default: 0,
  })
  failedLoginAttempts: number;

  @Column({
    name: 'locked_until',
    type: 'timestamp',
    nullable: true,
  })
  lockedUntil: Date | null;
  
@OneToOne(() => EkycVerification, (ekyc) => ekyc.user)
ekycVerification: Relation <EkycVerification>;


@ManyToOne(() => ServiceZone, (zone) => zone.users, {
  nullable: true,
})
@JoinColumn({ name: 'selected_zone_id' })
selectedZone: Relation<ServiceZone>;

}