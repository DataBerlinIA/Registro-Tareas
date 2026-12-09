/**
 * Security Rules Verification Spec (Phase 0 TDD)
 * Documents the 12 adversarial ("Dirty Dozen") test cases verified against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write to Task',
    operation: 'create',
    path: '/tasks/t_99',
    auth: null,
    payload: { number: 99, trimester: 'Trimestre 2', date: '', subject: 'General', title: 'Hack', description: '', grades: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoof',
    operation: 'update',
    path: '/settings/public',
    auth: { uid: 'spoof', email: 'babeltranavila@gmail.com', email_verified: false },
    payload: { groupName: '4°B Hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Public Read of Private Security Doc',
    operation: 'get',
    path: '/settings/security',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Non-Admin Read of Admins Collection',
    operation: 'list',
    path: '/admins',
    auth: { uid: 'parent1', email: 'parent@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Task Create',
    operation: 'create',
    path: '/tasks/t_99',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { number: 99, trimester: 'Trimestre 2', date: '', subject: 'General', title: 'Test', description: '', grades: {}, isOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Student Update',
    operation: 'update',
    path: '/students/s_1',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { name: 'JOANNA', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning Attack',
    operation: 'create',
    path: '/tasks/bad$id!space',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { number: 99, trimester: 'Trimestre 2', date: '', subject: 'General', title: 'Test', description: '', grades: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'String Exhaustion on Task Description',
    operation: 'update',
    path: '/tasks/t_1',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { description: 'A'.repeat(2500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/tasks/t_100',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { number: 100, trimester: 'Trimestre 2', date: '', subject: 'General', title: 'Test', description: '', grades: {}, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Field Tampering on Student',
    operation: 'update',
    path: '/students/s_1',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { id: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Invalid Enum or Date Format',
    operation: 'update',
    path: '/tasks/t_1',
    auth: { uid: 'admin1', email: 'babeltranavila@gmail.com', email_verified: true },
    payload: { trimester: 'Trimestre 9', date: '2026/99/99' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Escalation',
    operation: 'create',
    path: '/admins/attacker_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { email: 'attacker@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
];
