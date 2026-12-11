import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

// FR-24 / FR-26: discount rule (percentage below market price).
// category = null means the platform default rule.
@Entity('discount_rule')
export class DiscountRule {
  @PrimaryGeneratedColumn({ name: 'rule_id' })
  ruleId: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string | null;

  @Column({ name: 'discount_percent', type: 'decimal', precision: 5, scale: 2 })
  discountPercent: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'created_by_admin_id', type: 'int', nullable: true })
  createdByAdminId: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
