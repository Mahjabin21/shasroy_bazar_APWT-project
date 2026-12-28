import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

// A registration that waits for its email code. It becomes a user only after the code is correct.
@Entity('pending_registrations')
@Index(['email', 'createdAt'])
export class PendingRegistration {
  @PrimaryColumn({ name: 'registration_id', type: 'uuid' })
  registrationId: string;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ name: 'mobile_number' })
  mobileNumber: string;

  @Column({ length: 254 })
  email: string;

  @Column({ name: 'date_of_birth', type: 'date' })
  dateOfBirth: string;

  @Column({ name: 'pin_hash' })
  pinHash: string;

  // Keyed hash of the newest code. Null when the code can no longer be used
  @Column({ name: 'code_hash', type: 'varchar', nullable: true })
  codeHash: string | null;

  @Column({ name: 'code_expires_at', type: 'timestamptz' })
  codeExpiresAt: Date;

  @Column({ name: 'code_sent_at', type: 'timestamptz' })
  codeSentAt: Date;

  @Column({ name: 'codes_sent', type: 'int', default: 1 })
  codesSent: number;

  @Column({ name: 'failed_attempts', type: 'int', default: 0 })
  failedAttempts: number;

  @Column({ name: 'blocked_until', type: 'timestamptz', nullable: true })
  blockedUntil: Date | null;

  @Index()
  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
