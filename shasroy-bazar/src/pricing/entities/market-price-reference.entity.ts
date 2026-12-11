import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// FR-23: market-price reference used by the pricing engine
@Entity('market_price_reference')
export class MarketPriceReference {
  @PrimaryGeneratedColumn({ name: 'reference_id' })
  referenceId: number;

  @Column({ type: 'varchar', length: 100 })
  category: string;

  // Optional: a reference for one specific product name inside the category
  @Column({ name: 'product_name', type: 'varchar', length: 150, nullable: true })
  productName: string | null;

  @Column({ type: 'varchar', length: 30 })
  unit: string;

  @Column({ name: 'market_price', type: 'decimal', precision: 10, scale: 2 })
  marketPrice: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'updated_by_admin_id', type: 'int', nullable: true })
  updatedByAdminId: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
