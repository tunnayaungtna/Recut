# Security Specification (`security_spec.md`)

## 1. Data Invariants
- **Invariant 1 (Authentication & Email Verification)**: Every read and write operation on `/recut_projects/{projectId}` requires an authenticated user with `request.auth.token.email_verified == true`.
- **Invariant 2 (Strict Ownership)**: A `RecutProject` document can only be created, read, updated, or deleted by its creator (`ownerId == request.auth.uid`).
- **Invariant 3 (Path Variable Hardening)**: `{projectId}` and `ownerId` must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters (`isValidId`).
- **Invariant 4 (Strict Schema & Volumetric Bounds)**: Every field in `RecutProject` must match the exact key allowlist, type, enum membership, and maximum character bounds defined in `firebase-blueprint.json`.
- **Invariant 5 (Temporal & Identity Immutability)**: On creation, `createdAt == request.time` and `updatedAt == request.time`. On update, `ownerId == resource.data.ownerId`, `createdAt == resource.data.createdAt`, and `updatedAt == request.time`.
- **Invariant 6 (Query Enforcer)**: `allow list` on `/recut_projects` explicitly verifies `resource.data.ownerId == request.auth.uid` so no user can list another user's projects.

## 2. The "Dirty Dozen" Payloads
1. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create a project.
2. **Identity Spoofing on Create**: User `uid_A` creating a project with `ownerId: "uid_B"`.
3. **Shadow Field Injection**: Valid payload plus extra key `isAdmin: true`.
4. **Path ID Poisoning**: Creating a document with `{projectId}` containing spaces/special chars or > 128 chars.
5. **Title Overflow (Denial of Wallet)**: Setting `title` to a 500-character string (exceeds `maxLength: 160`).
6. **Invalid Aspect Ratio Enum**: Setting `aspectRatio` to `"32:9"` (not in `["16:9", "2.39:1", "9:16", "4:3"]`).
7. **Invalid Subtitle Mode Enum**: Setting `subtitleMode` to `"french"` (not in `["bilingual", "myanmar", "english"]`).
8. **Invalid Resolution Enum**: Setting `resolution` to `"8K"` (not in `["4K", "2K", "1080p"]`).
9. **Spoofed Client Timestamp on Create**: Passing a fixed past/future timestamp for `createdAt` instead of `request.time`.
10. **Owner Hijack on Update**: Updating an existing project's `ownerId` to another user's UID.
11. **CreatedAt Mutation on Update**: Changing `createdAt` during an update operation.
12. **Blanket List Query Scraping**: User `uid_A` attempting to list `/recut_projects` where `ownerId == "uid_B"`.
