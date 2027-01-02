import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';

import { Administrator } from '../../administrator/entities/administrator.entity.js';

// NFR-13: one row for every action of an administrator. Rows are never changed or deleted by a person.
// Names are copied, so a record still makes sense after the store, the organisation or the admin is gone.
@Entity('admin_action')
@Index(['targetType', 'createdAt'])
export class AdminAction {
  @PrimaryGeneratedColumn({ name: 'action_id' })
  actionId: number;

  @ManyToOne(() => Administrator, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'admin_id' })
  admin: Relation<Administrator> | null;

  @Column({ name: 'admin_name', length: 100 })
  adminName: string;

  // for example MERCHANT_APPROVED
  @Column({ name: 'action', length: 50 })
  action: string;

  // for example merchant, and the number and name of that store
  @Column({ name: 'target_type', length: 30 })
  targetType: string;

  @Column({ name: 'target_id', type: 'int', nullable: true })
  targetId: number | null;

  @Column({ name: 'target_name', type: 'varchar', length: 250, nullable: true })
  targetName: string | null;

  @Column({ name: 'previous_status', type: 'varchar', length: 40, nullable: true })
  previousStatus: string | null;

  @Column({ name: 'new_status', type: 'varchar', length: 40, nullable: true })
  newStatus: string | null;

  // the reason, or what was set
  @Column({ name: 'details', type: 'text', nullable: true })
  details: string | null;

  // false until the action is finished (see ActionLogInterceptor)
  @Column({ name: 'finished', default: false })
  finished: boolean;

  @Index()
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
