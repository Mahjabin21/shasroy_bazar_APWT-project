import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// D-05: where a market price comes from
export enum PriceSourceType {
  // the price list that the admin imports, made from the TCB daily report
  PRICE_LIST = 'PRICE_LIST',
  // one price typed by an admin
  ADMIN = 'ADMIN',
}

// FR-23: market-price reference used by the pricing engine.
// A new price never changes an old row: the old one stays, not active, as history.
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

  @Column({ name: 'source_type', type: 'varchar', length: 20, default: PriceSourceType.ADMIN })
  sourceType: PriceSourceType;

  @Column({ name: 'source_name', type: 'varchar', length: 150, default: 'Added by an admin' })
  sourceName: string;

  // The day of the price, not the day it was saved
  @Column({ name: 'price_date', type: 'date' })
  priceDate: string;

  // Only for an imported price: marketPrice is the middle of these two
  @Column({ name: 'lowest_price', type: 'decimal', precision: 10, scale: 2, nullable: true })
  lowestPrice: string | null;

  @Column({ name: 'highest_price', type: 'decimal', precision: 10, scale: 2, nullable: true })
  highestPrice: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'updated_by_admin_id', type: 'int', nullable: true })
  updatedByAdminId: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
