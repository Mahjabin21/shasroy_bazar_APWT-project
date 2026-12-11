import { IsIn } from 'class-validator';

export const ORDER_STATUSES = [
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Cancelled',
  'No Show',
];

export class UpdateOrderStatusDto {
  @IsIn(ORDER_STATUSES)
  order_status: string;
}
