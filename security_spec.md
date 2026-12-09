# Security Specification — Registro de Tareas 4°B

## 1. Data Invariants

1. **Public Read-Only Classroom View (No PII)**: Parents access the public register without signing in. Only non-PII classroom documents (`/settings/public`, `/students/{studentId}`, `/tasks/{taskId}`) are readable publicly. No emails, phone numbers, addresses, or passwords exist in public collections.
2. **Strict Admin-Only Writes**: Only verified teacher administrators (`request.auth != null && request.auth.token.email_verified == true` matching bootstrap admin email or an entry in `/admins/{uid}`) may create, update, or delete any document.
3. **Isolated Security Credentials**: `/settings/security` holds the SHA-256 hash of the teacher password and is strictly restricted to `isAdmin()` for both reads and writes.
4. **Strict Schema & Volumetric Guards**: Every string field enforces `.size()`, every document ID passes `isValidId()`, every write checks `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update, and all timestamps strictly equal `request.time`.
5. **Immutable Creation Fields**: `createdAt` on students, tasks, and admins cannot be modified after creation. `id` on students is immutable after creation.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Write to Task**: Anonymous user attempts `setDoc('/tasks/t_99', validTask)`.
2. **Unverified Admin Email Spoof**: User with matching email but `email_verified: false` attempts to update `/settings/public`.
3. **Public Read of Private Security Doc**: Anonymous parent attempts `getDoc('/settings/security')`.
4. **Public Read of Admins Collection**: Non-admin user attempts `getDoc('/admins/uid1')` or `list('/admins')`.
5. **Shadow Field Injection on Task Create**: Admin attempts to create `/tasks/t_99` with extra field `isOverride: true`.
6. **Shadow Field Injection on Student Update**: Admin attempts to update `/students/s_1` with undeclared key `role: 'admin'`.
7. **ID Poisoning Attack**: Admin attempts to create `/tasks/invalid$id!with*spaces` or a >128 char doc ID.
8. **String Exhaustion (Denial of Wallet)**: Admin attempts to write a 5,000-char `description` on `/tasks/t_1` (limit 2000) or 300-char `title` (limit 100).
9. **Client Timestamp Forgery**: Admin attempts to create `/tasks/t_99` with a client-forged `createdAt` not equal to `request.time`.
10. **Immutable Field Tampering**: Admin attempts to change `createdAt` or `id` on `/students/s_1`.
11. **Invalid Enum / Date Pattern**: Admin attempts to set `trimester: 'Trimestre 9'` or `date: 'not-a-date'` on `/tasks/t_1`.
12. **Self-Assigned Admin Escalation**: Authenticated non-admin user attempts `setDoc('/admins/' + uid, { email: 'attacker@x.com', role: 'admin', createdAt: serverTimestamp() })`.
