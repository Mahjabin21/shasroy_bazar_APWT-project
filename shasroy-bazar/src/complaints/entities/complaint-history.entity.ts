
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';

import { Complaint } from './complaint.entity.js';
import { Administrator } from '../../administrator/entities/administrator.entity.js';

import type { Relation } from 'typeorm';

@Entity('complaint_history')
export class ComplaintHistory {
  @PrimaryGeneratedColumn({ name: 'history_id' })
  historyId: number;

  @ManyToOne(() => Complaint, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'complaint_id' })
  complaint: Relation<Complaint>;

  @ManyToOne(() => Administrator, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'admin_id' })
  admin: Relation<Administrator> | null;

  @Column({ name: 'action', length: 50 })
  action: string;

  @Column({
  name: 'previous_status',
  type: 'varchar',
  length: 30,
  nullable: true,
})
previousStatus: string | null;

@Column({
  name: 'new_status',
  type: 'varchar',
  length: 30,
  nullable: true,
})
newStatus: string | null;

@Column({
  name: 'notes',
  type: 'text',
  nullable: true,
})
notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;
}
