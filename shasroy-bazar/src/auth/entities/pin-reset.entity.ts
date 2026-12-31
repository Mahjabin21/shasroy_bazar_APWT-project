import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

// A request for a new PIN that waits for its email code.
// It is also saved when the number has no account, so that both cases look the same from outside.
@Entity('pin_resets')
@Index(['mobileNumber', 'createdAt'])
export class PinReset {
  @PrimaryColumn({ name: 'reset_id', type: 'uuid' })
  resetId: string;

  // which login: the customer number or the store number
  @Column({ name: 'login_type', length: 10 })
  loginType: 'user' | 'merchant';

  @Column({ name: 'mobile_number', length: 15 })
  mobileNumber: string;

  // Keyed hash of the code. Null when the code can no longer be used
  @Column({ name: 'code_hash', type: 'varchar', nullable: true })
  codeHash: string | null;

  @Column({ name: 'code_expires_at', type: 'timestamptz' })
  codeExpiresAt: Date;

  @Column({ name: 'failed_attempts', type: 'int', default: 0 })
  failedAttempts: number;

  @Index()
  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
