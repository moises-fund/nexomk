# Access management

- Access management lives in `src/modules/access` and reuses Auth identities, `profiles`, company memberships and the existing permission readers; only membership-scoped individual overrides are a new access table, preventing parallel identities.
- Access writes serialize under `access_lock`, validate the caller's effective permissions and preserve an active administrator; individual denial takes precedence and no caller may grant permissions they do not hold.
- Mandatory initial password changes are cleared only by the Auth password lifecycle trigger, and inactive or revoked sessions are denied by permission readers; browser polling only refreshes the visible menus and caches.
- Order confirmation, processing and conclusion and stock entries, exits and adjustments each have separate permission actions, mirrored by domain configuration and transactional PostgreSQL functions; legacy profile grants are backfilled rather than silently revoked.
