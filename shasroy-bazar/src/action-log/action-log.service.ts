import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Administrator } from '../administrator/entities/administrator.entity.js';
import { MAX_ID } from '../common/max-id.js';
import { LoggedAction, targets } from './action-list.js';
import { SearchActionsDto } from './dto/search-actions.dto.js';
import { AdminAction } from './entities/admin-action.entity.js';

@Injectable()
export class ActionLogService {
  private readonly logger = new Logger(ActionLogService.name);

  constructor(
    @InjectRepository(AdminAction)
    private readonly actions: Repository<AdminAction>,
  ) {}

  // The name and status of a target. Nothing for a wrong number: the route itself gives the error message
  private async look(type: string, id: number | null): Promise<{ name: string | null; status: string | null }> {
    const rows = id && targets[type] ? await this.actions.query(targets[type], [id]) : [];
    return rows[0] ?? { name: null, status: null };
  }

  // Before the action, so a deleted organisation still has its name here
  async start(adminId: number, logged: LoggedAction, targetId: unknown): Promise<AdminAction> {
    const number = Number(targetId);
    const id = Number.isInteger(number) && number > 0 && number <= MAX_ID ? number : null;
    const admin = await this.actions.manager.findOneBy(Administrator, { adminId });
    const target = await this.look(logged.type, id);

    return this.actions.save(
      this.actions.create({
        admin,
        adminName: admin?.fullName ?? `Admin #${adminId}`,
        action: logged.action,
        targetType: logged.type,
        targetId: id,
        targetName: target.name?.slice(0, 250) ?? null,
        previousStatus: target.status,
      }),
    );
  }

  // The action is done. A problem here must not turn a finished action into an error, so the row just stays unfinished
  async finish(entry: AdminAction, details: string | null) {
    try {
      const { status } = await this.look(entry.targetType, entry.targetId);
      await this.actions.update(entry.actionId, { finished: true, newStatus: status, details: details?.slice(0, 1000) ?? null });
    } catch (error) {
      this.logger.error(`Action ${entry.actionId} is done, but its record could not be completed`, error);
    }
  }

  // The action was refused, so nothing happened
  async cancel(entry: AdminAction) {
    try {
      await this.actions.delete(entry.actionId);
    } catch (error) {
      this.logger.error(`Action ${entry.actionId} was refused, but its record could not be taken away`, error);
    }
  }

  async search(filters: SearchActionsDto) {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 10;
    const query = this.actions.createQueryBuilder('a');

    if (filters.type) {
      query.andWhere('a.targetType = :type', { type: filters.type });
    }
    // whole days in Bangladesh
    if (filters.from) {
      query.andWhere("a.createdAt >= CAST(:from AS date)::timestamp AT TIME ZONE 'Asia/Dhaka'", { from: filters.from });
    }
    if (filters.to) {
      query.andWhere("a.createdAt < (CAST(:to AS date) + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'", { to: filters.to });
    }
    const word = filters.q?.trim();
    if (word) {
      query.andWhere("(a.adminName ILIKE :word OR a.targetName ILIKE :word OR a.details ILIKE :word OR '#' || a.targetId = :number)", {
        word: `%${word.replace(/[\\%_]/g, '\\$&')}%`,
        number: word.startsWith('#') ? word : `#${word}`,
      });
    }

    const [items, total] = await query
      .orderBy('a.actionId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }
}
