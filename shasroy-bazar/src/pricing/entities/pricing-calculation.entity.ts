import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

// FR-24 audit: every price calculation with the reference and rule it used
@Entity('pricing_calculation')
@Index(['listingId'])
@Index(['bundleId'])
export class PricingCalculation {
  @PrimaryGeneratedColumn({ name: 'calculation_id' })
  calculationId: number;

  @Column({ name: 'listing_id', type: 'int', nullable: true })
  listingId: number | null;

  @Column({ name: 'bundle_id', type: 'int', nullable: true })
  bundleId: number | null;

  // MRP | MARKET_REFERENCE (older rows also have MERCHANT_ORIGINAL_PRICE)
  @Column({ name: 'reference_source', type: 'varchar', length: 30 })
  referenceSource: string;

  @Column({ name: 'reference_id', type: 'int', nullable: true })
  referenceId: number | null;

  @Column({ name: 'reference_price', type: 'decimal', precision: 10, scale: 2 })
  referencePrice: string;

  @Column({ name: 'discount_rule_id', type: 'int', nullable: true })
  discountRuleId: number | null;

  @Column({ name: 'discount_percent', type: 'decimal', precision: 5, scale: 2 })
  discountPercent: string;

  @Column({ name: 'calculated_price', type: 'decimal', precision: 10, scale: 2 })
  calculatedPrice: string;

  @CreateDateColumn({ name: 'calculated_at' })
  calculatedAt: Date;
}
