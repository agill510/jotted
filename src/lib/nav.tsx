import { createContext, useContext } from 'react';

import type { NewNote } from './store';

export type Nav = {
  /** Open a note in the editor. */
  open: (id: string) => void;
  /** Start a new note and open it. */
  create: (opts?: NewNote) => string;
  /** Record a voice memo into a note (a new note when no id is given). */
  record: (noteId?: string) => void;
  /** Open a voice memo's summary and transcript. */
  openMemo: (noteId: string, memoId: string) => void;
  /** Feed filter: '' (all), 'voice', 'lists', 'files', 'pinned', or a tag name. */
  filter: string;
  setFilter: (f: string) => void;
  /** A short message near the bottom, with an optional Undo. */
  toast: (text: string, undo?: () => void) => void;
};

export const NavCtx = createContext<Nav | null>(null);
export const useNav = () => {
  const n = useContext(NavCtx);
  if (!n) throw new Error('useNav outside NavCtx');
  return n;
};
