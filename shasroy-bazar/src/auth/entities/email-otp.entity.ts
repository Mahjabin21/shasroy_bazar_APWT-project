import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// FR-01.1: one row per email that is being verified.
// Only a hash of the code is stored, never the code itself.
@Entity('email_otp')
export class EmailOtp {
  @PrimaryGeneratedColumn({ name: 'email_otp_id' })
  emailOtpId: number;

  @Column({ type: 'varchar', length: 120, unique: true })
  email: string;

  @Column({ name: 'code_hash', type: 'varchar', length: 100, nullable: true })
  codeHash: string | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  // Wrong codes typed for the current code
  @Column({ type: 'int', default: 0 })
  attempts: number;

  // Codes sent since the last block or quiet period
  @Column({ name: 'send_count', type: 'int', default: 0 })
  sendCount: number;

  @Column({ name: 'last_sent_at', type: 'timestamptz', nullable: true })
  lastSentAt: Date | null;

  @Column({ name: 'blocked_until', type: 'timestamptz', nullable: true })
  blockedUntil: Date | null;
}
