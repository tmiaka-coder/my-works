export type ExamVersion = 'SY0-801' | 'SY0-701'
export type SupportLevel = 'beginner' | 'intermediate' | 'exam'
export type QuestionView = 'original' | 'structure' | 'translation'
export type ContentReviewStatus = 'draft' | 'reviewed'

export interface VocabularyItem {
  term: string
  meaning: string
  pronunciation: string
  explanation: string
}

export interface QuestionSegment {
  situation: string
  problem: string
  prompt: string
}

export interface AnswerOption {
  id: 'A' | 'B' | 'C' | 'D'
  text: string
  translation: string
  elimination: string
}

export interface PracticeQuestion {
  id: string
  contentReviewStatus: ContentReviewStatus
  versionAlignment: Partial<Record<ExamVersion, 'unverified' | 'verified'>>
  versionAlignmentNote: string
  versions: ExamVersion[]
  domain: string
  domainJa: string
  keywords: string[]
  intent: string
  prompt: string
  translation: string
  segments: QuestionSegment
  options: AnswerOption[]
  answer: AnswerOption['id']
  explanation: {
    summary: [string, string, string]
    evidence: string
  }
  vocabulary: VocabularyItem[]
}

export interface AnswerRecord {
  questionId: string
  answer: AnswerOption['id']
  correct: boolean
  answeredAt: string
  seconds: number
}

export interface SavedWord extends VocabularyItem {
  questionId: string
  example: string
  due: boolean
}

export interface MockExamRecord {
  id: string
  version: ExamVersion
  minutes: number
  dictionary: boolean
  startedAt: string
  finishedAt: string
  answers: Record<string, AnswerOption['id']>
  flags: string[]
  durations: Record<string, number>
}
