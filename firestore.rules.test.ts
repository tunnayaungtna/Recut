/**
 * Firestore Security Rules Test Specification (Dirty Dozen Verification)
 * Verifies that all 12 adversarial payloads against /recut_projects/{projectId} return PERMISSION_DENIED.
 */

export interface DirtyPayloadTestCase {
  id: number;
  name: string;
  auth: { uid: string; email_verified: boolean } | null;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyPayloadTestCase[] = [
  {
    id: 1,
    name: 'Unverified Email Write',
    auth: { uid: 'user_1', email_verified: false },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', title: 'Valid Title' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Create',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_2', title: 'Spoofed Owner' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', title: 'Shadow', isVerifiedAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Path ID Poisoning',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/invalid id with spaces!',
    payload: { ownerId: 'user_1', title: 'Bad ID' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Title Overflow (>160 chars)',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', title: 'A'.repeat(200) },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Invalid Aspect Ratio Enum',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', aspectRatio: '32:9' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Invalid Subtitle Mode Enum',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', subtitleMode: 'spanish' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Resolution Enum',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', resolution: '8K' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Spoofed Client Timestamp on Create',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'create',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_1', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Owner Hijack on Update',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'update',
    path: '/recut_projects/proj_1',
    payload: { ownerId: 'user_2' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'CreatedAt Mutation on Update',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'update',
    path: '/recut_projects/proj_1',
    payload: { createdAt: '2025-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-Tenant List Query Scraping',
    auth: { uid: 'user_1', email_verified: true },
    operation: 'list',
    path: '/recut_projects',
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
