# SecPlus Easy English

A Japanese-first study app for practicing original Security+ style questions in English. This MVP stores question content as JSON and keeps learner settings, answers, flags, and saved vocabulary in browser `localStorage`.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## Add questions

Add question objects to [`src/data/questions.json`](./src/data/questions.json) and keep their structure aligned with [`src/types/question.ts`](./src/types/question.ts). The current MFA and phishing examples are original practice questions, not official CompTIA exam items.

Each question includes version tags and an alignment status, a domain, an intent keyword, English and Japanese prompts, situation/problem/prompt segments, four translated options with elimination notes, an answer, a short explanation, and vocabulary entries. The current MFA and phishing questions are original draft examples tagged for both `SY0-801` and `SY0-701`; their version alignment is explicitly unverified. Do not mark a question as reviewed or its alignment as verified until its technical answer and mapping have been checked against the relevant authoritative objective list. These tags are organizational metadata, not an endorsement or claim of official exam coverage.

Run `npm run validate:questions` to check IDs, version metadata, prompt segments, options, evidence, and vocabulary before adding content. `npm run build` runs this validation automatically.

Learner state is saved under the `secplus-easy-en` localStorage key. Clearing browser storage resets local progress. Use **ホーム → 学習データのバックアップ** to download a JSON backup or restore one. Importing replaces the current local progress after confirmation; store exported files somewhere private and safe.

Mock exam attempts are saved locally, including selected answers and per-question elapsed time. The current question set is only a short sample, so its score and reading-fatigue comparison are practice feedback, not a representative exam score or prediction.

## Accessibility checks

The UI includes a skip link, visible keyboard focus, keyboard-operable controls, Escape-to-close dialogs with focus return/trapping, semantic navigation, and live answer/timer feedback. These are implementation measures, not a claim of certified WCAG 2.1 AA conformance. Before release, test the complete app with keyboard-only navigation, a screen reader, browser zoom/text resizing, and contrast-checking tools at the supported responsive breakpoints.

## Notice

本アプリは個人の学習用ツールであり、CompTIA公式の教材ではありません。"CompTIA" and "Security+" are registered trademarks of CompTIA, Inc.
