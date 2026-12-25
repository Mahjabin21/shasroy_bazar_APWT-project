import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Merchant } from './merchant.entity.js';

// FR-11: credentials and supporting documents submitted by a merchant
@Entity('merchant_document')
@Index(['merchantId'])
export class MerchantDocument {
  @PrimaryGeneratedColumn({ name: 'document_id' })
  documentId: number;

  @Column({ name: 'merchant_id', type: 'int' })
  merchantId: number;

  @ManyToOne(() => Merchant, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'merchant_id' })
  merchant: Relation<Merchant>;

  @Column({ name: 'document_type', type: 'varchar', length: 50 })
  documentType: string;

  @Column({ name: 'document_url', type: 'varchar', length: 500 })
  documentUrl: string;

  @CreateDateColumn({ name: 'submitted_at' })
  submittedAt: Date;
}
