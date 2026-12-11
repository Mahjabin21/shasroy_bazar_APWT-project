import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

// FR-05: tokens invalidated by logout. Only a SHA-256 hash of the token is
// stored, never the token itself.
@Entity('revoked_token')
export class RevokedToken {
  @PrimaryGeneratedColumn({ name: 'revoked_token_id' })
  revokedTokenId: number;

  @Column({ name: 'token_hash', type: 'varchar', length: 64, unique: true })
  tokenHash: string;

  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt: Date;

  @CreateDateColumn({ name: 'revoked_at' })
  revokedAt: Date;
}
