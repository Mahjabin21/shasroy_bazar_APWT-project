import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

// FR-44: a pickup code has only 6 digits, so without a limit a store could try
// every code and hand over an order without the customer.
// Tries are counted for each store and order together, not for each IP address,
// so another store cannot use up the tries.
@Injectable()
export class PickupCodeGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    // Number(): /orders/7 and /orders/007 are the same order
    return `pickup-${req.user.merchantId}-${Number(req.params.id)}`;
  }

  protected async throwThrottlingException(
    _context: ExecutionContext,
    detail: { timeToBlockExpire: number },
  ): Promise<void> {
    const minutes = Math.ceil(detail.timeToBlockExpire / 60);
    throw new HttpException(
      `Too many wrong tries for this order. Try again in ${minutes} minute(s).`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
