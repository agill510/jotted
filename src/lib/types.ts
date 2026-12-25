/** One checklist line inside a note. */
export type Item = { id: string; text: string; done: boolean };

/** A line of a voice memo transcript, `t` seconds from the start. */
export type Seg = { t: number; text: string };

/** Made on the phone from the transcript (no server). */
export type MemoSummary = { summary: string; points: string[]; actions: Item[] };

type Base = { id: string; createdAt: number };

/**
 * Something attached to a note. Small things (thumbnails, text) live in the note itself and sync with the
 * account. Big things (the recording, the full photo, a file) are kept on this device under `blob`.
 */
export type Attachment =
  | (Base & { kind: 'image'; thumb: string; blob?: string; w: number; h: number })
  | (Base & { kind: 'link'; url: string; title?: string })
  | (Base & { kind: 'file'; name: string; size: number; mime: string; blob: string })
  | (Base & {
      kind: 'voice';
      blob?: string;
      mime?: string;
      /** Seconds. */
      duration: number;
      /** 0..1 loudness bars for the waveform (about 64). */
      levels: number[];
      segs: Seg[];
      /** Seconds where Mark was tapped. */
      marks: number[];
      summary: MemoSummary | null;
    });

export type AttachmentKind = Attachment['kind'];

export type Note = {
  id: string;
  title: string;
  body: string;
  /** Set when the note is a checklist. The body stays as an optional line above the list. */
  items: Item[] | null;
  /** Lower-case tag names, without the #. */
  tags: string[];
  pinned: boolean;
  /** Kept out of the feed; shown under Hidden in the filter sheet. */
  hidden?: boolean;
  attachments?: Attachment[];
  createdAt: number;
  updatedAt: number;
  /** In Recently deleted since this time. Purged after 30 days. */
  deletedAt?: number | null;
};

/** Notes list order. */
export type Sort = 'newest' | 'oldest' | 'edited' | 'az';

export type State = {
  onboarded: boolean;
  name: string;
  /** Profile photo as a small JPEG data URI. */
  photo?: string | null;
  notes: Note[];
  sort?: Sort;
};
