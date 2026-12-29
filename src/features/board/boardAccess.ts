// src/features/board/boardAccess.ts
import { PERMISSIONS } from '@/features/auth/permissions';

/** P226h: everyone who is signed in; all three roles have board.view. The database checks it too. */
export const canSeeBoard = (permissions: readonly string[]): boolean => permissions.includes(PERMISSIONS.boardView);
