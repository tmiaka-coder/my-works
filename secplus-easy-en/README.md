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

Each question includes version tags, a domain, an intent keyword, English and Japanese prompts, situation/problem/prompt segments, four translated options with elimination notes, an answer, a short explanation, and vocabulary entries. The current examples are tagged for both `SY0-801` and `SY0-701`; update the tags when adding version-specific content.

Learner state is saved under the `secplus-easy-en` localStorage key. Clearing browser storage resets local progress.

## Notice

本アプリは個人の学習用ツールであり、CompTIA公式の教材ではありません。"CompTIA" and "Security+" are registered trademarks of CompTIA, Inc.
