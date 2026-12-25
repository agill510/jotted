# Jotted

**Note taker.** Jotted is for notes, checklists and voice memos. Voice memos come back as a transcript with the key points and to-dos pulled out, all worked out on the phone.

[Open the live app](https://jotted.anmolgill.cv) · [Case study](https://anmolgill.cv/work/apps/jotted)

![Screenshots](docs/screenshots.png)

## What it does

- Notes and checklists that save as you type, with tags, pins and undo.
- Voice memos with a live waveform, a transcript, a summary and action items. No AI service involved.
- Photos, links and files attached to any note.
- Recently deleted, kept for 30 days, and Markdown export.
- Works without a connection. Signing in adds sync between devices.

**Look:** Geist, black on white, one red dot while recording.

## Run it

You need Node 22 or newer.

```bash
git clone https://github.com/agill510/jotted.git
cd jotted
npm install
npm run web        # in the browser, with sample data
npm start          # then scan the code with Expo Go
```

Voice memos on a phone need a development build (`npx eas-cli@latest build --profile development`), not Expo Go. In the browser, transcripts depend on the browser's own speech recognition.

## Set it up for real

Copy `.env.example` to `.env`. Everything in it is optional.

### Accounts and sync

Accounts use [Supabase](https://supabase.com): a six-digit code by email, and one private row per person protected by row-level security.

1. Create a Supabase project and run `supabase/001_app_state.sql` in its SQL editor.
2. Put the project URL and publishable key in `.env`.
3. In Supabase, add `{{ .Token }}` to the Magic Link email template so the email contains the code.
4. For EAS builds, add the same variables to your EAS environment.

### Build for the web

```bash
pip install pillow
npm run build:web  # writes an installable site to web-app/
```

The web build asks for an account, so set up Supabase first. If you publish your own version, change the bundle ids in `app.json` and the privacy, terms and support links in `src/ui/Legal.tsx`.

## Find your way around

Expo SDK 58, React Native and TypeScript. One codebase for iPhone, Android and web.

- `src/App.tsx`: app shell and tabs
- `src/screens/`: one file per screen
- `src/ui/`: theme, shared components and motion
- `src/lib/`: data, stats, storage and sync
- `src/lib/recorder.ts` and `recorder.native.ts`: recording and transcripts
- `src/lib/summarize.ts`: the summary, key points and action items
- `src/lib/blobs.ts`: recordings and files, kept on the device

```bash
npm test
npm run typecheck
npm run lint
```

## License

The code is under the [MIT License](LICENSE). Data, fonts and services from other people keep their own terms: see [NOTICE.md](NOTICE.md).

The Jotted name and logo identify the original app. Please use your own if you publish a version.

Made by [Anmol Gill](https://anmolgill.cv).
