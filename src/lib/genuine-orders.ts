/**
 * The one definition of which orders count as real sales. Sample reports and Customers both use it.
 *
 * Test orders are the ones a person excluded in OPS (seo.order_exclusions, kept in Search & AI,
 * Business impact). Nothing else marks an order as a test. `o` is orders.orders.
 */
export const IS_TEST_ORDER_SQL = `EXISTS (SELECT 1 FROM seo.order_exclusions e WHERE e.order_id = o.id AND e.restored_at IS NULL)`

/** Payment confirmed, not cancelled, not a test. Unpaid cash orders count once payment is confirmed. */
export const GENUINE_ORDER_SQL = `(o.payment_status = 'paid' AND o.status <> 'cancelled' AND NOT ${IS_TEST_ORDER_SQL})`
