import type { EntityManager } from 'typeorm';

// A mobile number is either a customer number (users) or a store number (merchants), never both.
// The two tables cannot share a unique column, so two requests for one number wait for each other here.
// The lock ends with the transaction.
export async function lockPhone(manager: EntityManager, mobileNumber: string) {
  await manager.query('select pg_advisory_xact_lock(hashtext($1))', [`phone:${mobileNumber}`]);
}
