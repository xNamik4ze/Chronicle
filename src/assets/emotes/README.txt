Drop your emote images into this folder (png, webp, gif, svg, jpg), named after the ids below.
Any emote without an image automatically falls back to the system emoji.

  happy     😆  Happy
  sad       😭  Sad
  tired     🫠  Tired
  angry     😤  Angry
  neutral   😐  Neutral (default)
  study     🤯  Studying
  bored     🙄  Bored
  sleepy    😴  Sleepy
  cool      😎  Cool
  unsure    🫣  Undecided

Example: src/assets/emotes/happy.png. After adding a file, restart `npm start` (or run `npm run build`).
Images should be square, at least 64x64.
To change an emote's image or name, edit src/features/journal/mood.ts (keep the `emoji` field unchanged so old entries still match).
Old entries that used emoji from earlier sets still display normally; when reopened, the cell with the same meaning (😄 → 😆, 😢 → 😭...) is highlighted. Data is not changed.
