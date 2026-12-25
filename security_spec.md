# Debatably Security Specification

## 1. Data Invariants
1. Private user accounts (`/users/{userId}`) are strictly readable and writable only by `request.auth.uid == userId`.
2. Conferences (`/conferences/{conferenceId}`) can only be read, listed, or updated by `ownerUid == request.auth.uid` or members listed in `memberUids`, and deleted only by `ownerUid`.
3. Conference subcollections (`messages`, `tasks`, `files`, `roster`) require parent conference membership via `get()`, verifying `authorUid == request.auth.uid` on create.
4. Public community profiles, directory conferences, and forum posts contain zero PII (no emails, phones, addresses).
5. Invitations (`/invitations/{inviteId}`) contain `recipientEmail` and are strictly private to `senderUid == request.auth.uid`.
6. All server timestamps (`createdAt`, `updatedAt`) match `request.time`.
7. All document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded `<= 128` chars.
8. All strings and bounded arrays enforce `.size()` limits to prevent payload poisoning.
9. Roster entries (`/conferences/{conferenceId}/roster/{rosterId}`) restrict `status` strictly to `['Present & Voting', 'Present', 'Absent']`.
10. Feedback submissions (`/feedback/{feedbackId}`) require a verified email (`request.auth.token.email_verified == true`), force `status: 'received'` on create, enforce `rating` integer 1–5, and restrict `get`/`list` strictly to `authorUid == request.auth.uid`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/conferences/c1`.
2. User A attempting to create `/conferences/c1` with `ownerUid: "userB"`.
3. User A injecting an unknown shadow field `isAdmin: true` on `/users/userA`.
4. User A reading `/users/userB`.
5. User A reading `/invitations/inv1` belonging to User B.
6. User A writing a conference message with `authorUid: "userB"`.
7. User A writing a conference with an oversized `name` (> 120 chars).
8. User A writing a `createdAt` timestamp in the past (not `request.time`).
9. User A updating immutable `ownerUid` on `/conferences/c1`.
10. User A writing to `/conferences/c1/tasks/t1` or `/conferences/c1/roster/r1` when User A is not in `c1.memberUids`.
11. User A creating `/conferences/c1/roster/r1` with invalid `status: "Observer"`.
12. Unverified email user creating `/feedback/f1`, or User A listing/reading User B's feedback, or submitting `status: "planned"` / `rating: 9`.
