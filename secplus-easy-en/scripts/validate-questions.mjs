import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const file = new URL('../src/data/questions.json', import.meta.url)
const questions = JSON.parse(await readFile(file, 'utf8'))
const allowedVersions = new Set(['SY0-701', 'SY0-801'])
const allowedOptions = new Set(['A', 'B', 'C', 'D'])
const ids = new Set()

assert.ok(Array.isArray(questions) && questions.length > 0, 'questions.json must contain at least one question')

for (const [index, question] of questions.entries()) {
  const context = `Question ${index + 1}${question.id ? ` (${question.id})` : ''}`
  assert.equal(typeof question.id, 'string', `${context}: id is required`)
  assert.ok(!ids.has(question.id), `${context}: duplicate id`)
  ids.add(question.id)
  assert.ok(['draft', 'reviewed'].includes(question.contentReviewStatus), `${context}: content review status is required`)
  assert.ok(Array.isArray(question.versions) && question.versions.length > 0, `${context}: at least one version is required`)
  for (const version of question.versions) assert.ok(allowedVersions.has(version), `${context}: unsupported exam version ${version}`)
  assert.match(question.versionAlignmentNote, /\S/, `${context}: explain the version alignment`)
  assert.deepEqual(Object.keys(question.versionAlignment ?? {}).sort(), [...question.versions].sort(), `${context}: version alignment must be declared for each listed exam version`)
  for (const version of question.versions) {
    assert.ok(['unverified', 'verified'].includes(question.versionAlignment[version]), `${context}: set alignment status for ${version}`)
    if (question.contentReviewStatus === 'reviewed') {
      assert.equal(question.versionAlignment[version], 'verified', `${context}: reviewed questions must have verified version alignment`)
    }
  }
  for (const field of ['domain', 'domainJa', 'prompt', 'translation', 'intent']) {
    assert.equal(typeof question[field], 'string', `${context}: ${field} is required`)
    assert.ok(question[field].trim(), `${context}: ${field} must not be empty`)
  }
  for (const field of ['situation', 'problem', 'prompt']) {
    const segment = question.segments?.[field]
    assert.equal(typeof segment, 'string', `${context}: ${field} segment is required`)
    assert.ok(segment.trim(), `${context}: ${field} segment must not be empty`)
    assert.ok(question.prompt.includes(segment), `${context}: ${field} segment must appear in the full prompt`)
  }
  assert.deepEqual(
    question.options?.map((option) => option.id).sort(),
    [...allowedOptions].sort(),
    `${context}: exactly one A-D option is required`,
  )
  for (const option of question.options) {
    for (const field of ['text', 'translation', 'elimination']) {
      assert.equal(typeof option[field], 'string', `${context}: option ${option.id} needs ${field}`)
      assert.ok(option[field].trim(), `${context}: option ${option.id} ${field} must not be empty`)
    }
  }
  assert.ok(allowedOptions.has(question.answer), `${context}: answer must refer to an option`)
  assert.equal(question.explanation?.summary?.length, 3, `${context}: explanation must have exactly three summary lines`)
  assert.ok(question.explanation.summary.every((line) => typeof line === 'string' && line.trim()), `${context}: explanation summary lines must not be empty`)
  assert.match(question.explanation.evidence, /\S/, `${context}: an English evidence clue is required`)
  assert.ok(question.prompt.includes(question.explanation.evidence.split(' · ')[0]), `${context}: evidence clue must be grounded in the prompt`)
  assert.ok(Array.isArray(question.vocabulary) && question.vocabulary.length > 0, `${context}: vocabulary entries are required`)
  const terms = new Set()
  const searchableText = `${question.prompt} ${question.options.map((option) => option.text).join(' ')}`.toLowerCase()
  for (const word of question.vocabulary) {
    for (const field of ['term', 'meaning', 'pronunciation', 'explanation']) {
      assert.equal(typeof word[field], 'string', `${context}: vocabulary ${field} must be text`)
      assert.ok(word[field].trim(), `${context}: vocabulary ${field} must not be empty`)
    }
    assert.ok(!terms.has(word.term.toLowerCase()), `${context}: duplicate vocabulary term ${word.term}`)
    terms.add(word.term.toLowerCase())
    assert.ok(searchableText.includes(word.term.toLowerCase()), `${context}: vocabulary term "${word.term}" must appear in the question or an answer`)
  }
}

console.log(`Validated ${questions.length} original practice questions.`)
