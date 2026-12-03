# Security Specification — Better Than Beauty Stock Firestore

## Data Invariants

1. **Verified Identity**: Only signed-in users with `request.auth != null && request.auth.token.email_verified == true` may access `/products`, `/movements`, or `/workspaces`.
2. **Workspace Ownership & Admin**: Every document stores `ownerId` matching `request.auth.uid` on creation (`isAdminEmail()` can manage records across workspaces when `request.auth.token.email == 'belhassenbouhajja@gmail.com' && request.auth.token.email_verified == true`).
3. **Referential Integrity**: Every `StockMovement` must reference an existing or synchronously batched `Product` via `existsAfter(/databases/$(database)/documents/products/$(incoming().productId))`.
4. **Immutable Audit History**: `ownerId` and `createdAt` are immutable on `/products` and `/workspaces`; `/movements` cannot be updated from clients.
5. **Server Timestamps**: `createdAt` and `updatedAt` must equal `request.time` at write time.
6. **Strict Keys & Bounds**: Every document enforces exact key allowlists (`hasAll` + `hasOnly`), `affectedKeys().hasOnly(...)` on updates, numeric bounds, and string `.size()` limits.

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)

1. Unauthenticated read/list on `/products`.
2. Unverified email token (`email_verified: false`) attempting write on `/products`, even with admin email.
3. Spoofed `ownerId` on create (`ownerId != request.auth.uid`) by non-admin user.
4. Ghost/shadow field injection (`isVerified: true` or `role: "admin"`) on product create or update.
5. Oversized document ID (`1500` chars) failing `isValidId()`.
6. Negative stock (`stock: -5`) or negative threshold (`minStock: -1`).
7. Invalid category enum (`category: "Electronics"`).
8. Client-forged timestamp (`createdAt` or `updatedAt` != `request.time`).
9. Mutating immutable `createdAt` or `ownerId` on product update.
10. Blanket list query on `/products` without ownership filter by non-owner.
11. Orphaned `StockMovement` referencing a non-existent `productId`.
12. Modifying an existing `/movements` audit record (`update` is always denied).
