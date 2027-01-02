import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { catchError, mergeMap, Observable } from 'rxjs';

import { loggedActions } from './action-list.js';
import { ActionLogService } from './action-log.service.js';

// NFR-13: records what an administrator does, for every route in action-list.ts.
// The record is written before the action. When that is not possible the action does not run,
// so nothing an administrator does can be missing from the log.
@Injectable()
export class ActionLogInterceptor implements NestInterceptor {
  constructor(private readonly actionLog: ActionLogService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest();
    const logged = loggedActions[`${request.method} ${request.route?.path}`];

    if (!logged || request.user?.role !== 'admin') {
      return next.handle();
    }

    const { params, user } = request;
    const body = request.body ?? {};
    const entry = await this.actionLog.start(user.adminId, logged, logged.body ? body[logged.body] : params[logged.param ?? 'id']);

    return next.handle().pipe(
      catchError(async (error) => {
        await this.actionLog.cancel(entry);
        throw error;
      }),
      mergeMap(async (answer) => {
        // the route has checked the body by now
        const details = logged.details?.(body, params) ?? body.reason ?? body.resolutionNotes ?? body.admin_note;
        await this.actionLog.finish(entry, details ? String(details) : null);
        return answer;
      }),
    );
  }
}
