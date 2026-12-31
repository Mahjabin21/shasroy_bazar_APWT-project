// A store is open for customers only when it is approved and its owner's account is active.
// Used in queries that have the store as "merchant".
export const OPEN_STORE =
  "merchant.status = 'approved' AND EXISTS " +
  "(SELECT 1 FROM users owner WHERE owner.user_id = merchant.user_id AND owner.account_status = 'active')";

// The same rule for find() on merchants
export const openStore = { status: 'approved', user: { accountStatus: 'active' } };
