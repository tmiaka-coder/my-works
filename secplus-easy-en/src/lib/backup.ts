import type {
  AnswerOption, AnswerRecord, ExamVersion, MockExamRecord, SavedWord, SupportLevel,
} from '../types/question'

export type FontSize = 'normal' | 'large' | 'largest'

export interface StorageData {
  version: ExamVersion
  support: SupportLevel
  fontSize: FontSize
  contrast: boolean
  answers: AnswerRecord[]
  flags: string[]
  words: SavedWord[]
  mockExams: MockExamRecord[]
  lastIndex: number
}

export interface LearningBackup {
  format: 'secplus-easy-en-backup'
  formatVersion: 1
  exportedAt: string
  data: StorageData
}

export const STORAGE_KEY = 'secplus-easy-en'

export const defaults: StorageData = {
  version: 'SY0-701',
  support: 'beginner',
  fontSize: 'normal',
  contrast: false,
  answers: [],
  flags: [],
  words: [],
  mockExams: [],
  lastIndex: 0,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAnswerId(value: unknown): value is AnswerOption['id'] {
  return value === 'A' || value === 'B' || value === 'C' || value === 'D'
}

function isAnswerRecord(value: unknown): value is AnswerRecord {
  return isRecord(value)
    && typeof value.questionId === 'string'
    && isAnswerId(value.answer)
    && typeof value.correct === 'boolean'
    && typeof value.answeredAt === 'string'
    && Number.isFinite(value.seconds)
    && Number(value.seconds) >= 0
}

function isSavedWord(value: unknown): value is SavedWord {
  return isRecord(value)
    && typeof value.term === 'string'
    && typeof value.meaning === 'string'
    && typeof value.pronunciation === 'string'
    && typeof value.explanation === 'string'
    && typeof value.questionId === 'string'
    && typeof value.example === 'string'
    && typeof value.due === 'boolean'
}

function isAnswerMap(value: unknown): value is Record<string, AnswerOption['id']> {
  return isRecord(value) && Object.values(value).every(isAnswerId)
}

function isNumberMap(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((item) => Number.isFinite(item) && Number(item) >= 0)
}

function isMockExamRecord(value: unknown): value is MockExamRecord {
  return isRecord(value)
    && typeof value.id === 'string'
    && (value.version === 'SY0-701' || value.version === 'SY0-801')
    && Number.isFinite(value.minutes)
    && Number(value.minutes) > 0
    && typeof value.dictionary === 'boolean'
    && typeof value.startedAt === 'string'
    && typeof value.finishedAt === 'string'
    && isAnswerMap(value.answers)
    && Array.isArray(value.flags)
    && value.flags.every((flag) => typeof flag === 'string')
    && isNumberMap(value.durations)
}

export function isStorageData(value: unknown): value is StorageData {
  return isRecord(value)
    && (value.version === 'SY0-701' || value.version === 'SY0-801')
    && (value.support === 'beginner' || value.support === 'intermediate' || value.support === 'exam')
    && (value.fontSize === 'normal' || value.fontSize === 'large' || value.fontSize === 'largest')
    && typeof value.contrast === 'boolean'
    && Array.isArray(value.answers)
    && value.answers.every(isAnswerRecord)
    && Array.isArray(value.flags)
    && value.flags.every((flag) => typeof flag === 'string')
    && Array.isArray(value.words)
    && value.words.every(isSavedWord)
    && (value.mockExams === undefined || (Array.isArray(value.mockExams) && value.mockExams.every(isMockExamRecord)))
    && Number.isInteger(value.lastIndex)
    && Number(value.lastIndex) >= 0
}

export function parseLearningBackup(value: unknown): LearningBackup | null {
  if (!isRecord(value)
    || value.format !== 'secplus-easy-en-backup'
    || value.formatVersion !== 1
    || typeof value.exportedAt !== 'string'
    || !isStorageData(value.data)) return null

  return {
    format: 'secplus-easy-en-backup',
    formatVersion: 1,
    exportedAt: value.exportedAt,
    data: { ...defaults, ...value.data },
  }
}

export function createLearningBackup(data: StorageData): LearningBackup {
  return {
    format: 'secplus-easy-en-backup',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    data,
  }
}
