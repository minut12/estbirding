// src/features/board/boardAccess.ts
import { PERMISSIONS } from '@/features/auth/permissions';

/** P226d: only admins see the page until it is ready. The database already lets in everyone with board.view. */
export const canSeeBoard = (role: string | null, permissions: readonly string[]): boolean =>
  role === 'admin' && permissions.includes(PERMISSIONS.boardView);
