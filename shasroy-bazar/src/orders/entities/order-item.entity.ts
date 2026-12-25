import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import type { Relation } from 'typeorm';
import { OrderEntity } from './order.entity.js';

@Entity({ name: 'Order_Item' })
@Index(['order_id'])
export class OrderItemEntity {
  @PrimaryGeneratedColumn()
  item_id!: number;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_price!: string;

  @Column({ type: 'integer' })
  order_id!: number;

  @ManyToOne(() => OrderEntity, { nullable: false })
  @JoinColumn({ name: 'order_id' })
  order!: Relation<OrderEntity>;

  @Column({ type: 'integer', nullable: true })
  listing_id!: number | null;

  @Column({ type: 'integer', nullable: true })
  bundle_id!: number | null;

  // Not a database column: product or bundle name, filled in by addItemNames()
  item_name?: string;
}
