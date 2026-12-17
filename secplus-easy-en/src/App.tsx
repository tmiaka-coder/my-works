import { useEffect, useMemo, useRef, useState } from 'react'
import type { Ref } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, ChevronDown, CircleHelp,
  Clock3, Eye, EyeOff, Flag, GraduationCap, Home, ListChecks,
  Moon, RotateCcw, Settings2, ShieldCheck, Sparkles, Volume2, X,
} from 'lucide-react'
import questionsJson from './data/questions.json'
import {
  createLearningBackup, defaults, isStorageData, parseLearningBackup, STORAGE_KEY,
} from './lib/backup'
import type { StorageData } from './lib/backup'
import type {
  AnswerOption, AnswerRecord, ExamVersion, MockExamRecord, PracticeQuestion, QuestionView, SavedWord,
  SupportLevel,
} from './types/question'

const questions = questionsJson as PracticeQuestion[]
const disclaimer = '本アプリは個人の学習用ツールであり、CompTIA公式の教材ではありません。"CompTIA" and "Security+" are registered trademarks of CompTIA, Inc.'

type Tab = 'home' | 'practice' | 'vocabulary' | 'mock'
type FontSize = 'normal' | 'large' | 'largest'
type MockStage = 'setup' | 'exam' | 'review' | 'result'
function readStorage(): { data: StorageData; message: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { data: defaults, message: '' }
    const parsed: unknown = JSON.parse(saved)
    const normalized = parsed && typeof parsed === 'object'
      ? { ...defaults, ...parsed as Partial<StorageData> }
      : parsed
    if (isStorageData(normalized)) return { data: normalized, message: '' }
    return { data: defaults, message: '保存データの形式を確認できませんでした。上書きする前に、バックアップファイルがあればインポートしてください。' }
  } catch {
    return { data: defaults, message: '保存データを読み込めませんでした。ブラウザーの保存領域を確認するか、バックアップをインポートしてください。' }
  }
}

function speak(text: string) {
  const synthesis = window.speechSynthesis
  if (typeof synthesis?.speak !== 'function') {
    window.alert('このブラウザーでは音声読み上げを利用できません。')
    return
  }
  synthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  synthesis.speak(utterance)
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 3600).toString().padStart(2, '0')}:${Math.floor((seconds % 3600) / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}

function latestFor(answers: AnswerRecord[], id: string) {
  return [...answers].reverse().find((answer) => answer.questionId === id)
}

function reviewLabel(question: PracticeQuestion) {
  const alignmentVerified = question.versions.every((version) => question.versionAlignment[version] === 'verified')
  return question.contentReviewStatus === 'reviewed' && alignmentVerified
    ? '内容・試験範囲を確認済み'
    : 'オリジナル例題 · 試験範囲との対応は未確認'
}

function App() {
  const [initialStorage] = useState(readStorage)
  const [stored, setStored] = useState<StorageData>(initialStorage.data)
  const [storageMessage, setStorageMessage] = useState(initialStorage.message)
  const [backupMessage, setBackupMessage] = useState('')
  const [backupError, setBackupError] = useState(false)
  const importInput = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const initializedStorage = useRef(false)
  const mockStartedAt = useRef('')
  const mockRecordSaved = useRef(false)
  const [tab, setTab] = useState<Tab>('home')
  const [currentIndex, setCurrentIndex] = useState(stored.lastIndex)
  const [answer, setAnswer] = useState<AnswerOption['id'] | null>(null)
  const [startedAt, setStartedAt] = useState(Date.now())
  const [questionView, setQuestionView] = useState<QuestionView>('original')
  const [shownHints, setShownHints] = useState<string[]>([])
  const [wordPopup, setWordPopup] = useState<SavedWord | null>(null)
  const [reviewOnly, setReviewOnly] = useState(false)
  const [wordFilter, setWordFilter] = useState<'all' | 'due'>('all')
  const [flashcardIndex, setFlashcardIndex] = useState<number | null>(null)
  const [mockStage, setMockStage] = useState<MockStage>('setup')
  const [mockMinutes, setMockMinutes] = useState(90)
  const [mockDictionary, setMockDictionary] = useState(true)
  const [mockTime, setMockTime] = useState(0)
  const [showTimer, setShowTimer] = useState(true)
  const [mockAnswers, setMockAnswers] = useState<Record<string, AnswerOption['id']>>({})
  const [mockFlags, setMockFlags] = useState<string[]>([])
  const [mockIndex, setMockIndex] = useState(0)
  const [mockDurations, setMockDurations] = useState<Record<string, number>>({})
  const [mockExpired, setMockExpired] = useState(false)
  const [struckOut, setStruckOut] = useState<string[]>([])

  const { version, support, fontSize, contrast, answers, flags, words } = stored
  const versionQuestions = useMemo(
    () => questions.filter((question) => question.versions.includes(version)),
    [version],
  )
  const vocabularyLibrary = useMemo(() => {
    const seen = new Set<string>()
    return questions.flatMap((question) => question.vocabulary
      .filter((item) => {
        if (seen.has(item.term)) return false
        seen.add(item.term)
        return true
      })
      .map((item) => ({ ...item, questionId: question.id, example: question.prompt, due: false })))
  }, [])
  const practiceQuestions = useMemo(() => {
    if (!reviewOnly) return versionQuestions
    const reviewIds = new Set([
      ...flags,
      ...answers.filter((item) => !item.correct).map((item) => item.questionId),
    ])
    return versionQuestions.filter((question) => reviewIds.has(question.id))
  }, [answers, flags, reviewOnly, versionQuestions])
  const currentQuestion = practiceQuestions[currentIndex]
  const mockQuestion = versionQuestions[mockIndex]

  useEffect(() => {
    if (!initializedStorage.current) {
      initializedStorage.current = true
      return
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored, lastIndex: currentIndex }))
      setStorageMessage('')
    } catch {
      setStorageMessage('ブラウザーに学習データを保存できませんでした。空き容量やプライバシー設定を確認し、バックアップをダウンロードしてください。')
    }
  }, [stored, currentIndex])

  useEffect(() => {
    const isOpen = Boolean(wordPopup) || flashcardIndex !== null
    if (!isOpen) return
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = dialogRef.current
    const focusable = () => dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ) ?? []
    focusable()[0]?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setWordPopup(null)
        setFlashcardIndex(null)
      } else if (event.key === 'Tab') {
        const items = [...focusable()]
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus()
    }
  }, [Boolean(wordPopup) || flashcardIndex !== null])

  useEffect(() => {
    if (mockStage !== 'exam' || mockTime <= 0) return
    const activeQuestionId = mockQuestion?.id
    const interval = window.setInterval(() => {
      setMockTime((time) => {
        if (time <= 1) {
          window.clearInterval(interval)
          setMockExpired(true)
          setMockStage('review')
          return 0
        }
        return time - 1
      })
      if (activeQuestionId) {
        setMockDurations((current) => ({ ...current, [activeQuestionId]: (current[activeQuestionId] ?? 0) + 1 }))
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [mockStage, mockQuestion?.id])

  function updateStored(patch: Partial<StorageData>) {
    setStored((previous) => ({ ...previous, ...patch }))
  }

  function changeVersion(nextVersion: ExamVersion) {
    updateStored({ version: nextVersion })
    setCurrentIndex(0)
    setAnswer(null)
  }

  function beginPractice(index = 0, review = false) {
    setReviewOnly(review)
    setCurrentIndex(index)
    setAnswer(null)
    setStartedAt(Date.now())
    setQuestionView('original')
    setTab('practice')
  }

  function submitAnswer(choice: AnswerOption['id']) {
    if (!currentQuestion || answer) return
    const isCorrect = choice === currentQuestion.answer
    const nextRecord: AnswerRecord = {
      questionId: currentQuestion.id,
      answer: choice,
      correct: isCorrect,
      answeredAt: new Date().toISOString(),
      seconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
    }
    setAnswer(choice)
    updateStored({ answers: [...answers, nextRecord] })
  }

  function goToPractice(index: number) {
    setCurrentIndex(index)
    setAnswer(null)
    setStartedAt(Date.now())
    setShownHints([])
  }

  function toggleFlag(id: string) {
    updateStored({ flags: flags.includes(id) ? flags.filter((item) => item !== id) : [...flags, id] })
  }

  function saveQuestionWords(question: PracticeQuestion) {
    const newWords = question.vocabulary
      .filter((item) => !words.some((saved) => saved.term === item.term))
      .map((item) => ({
        ...item,
        questionId: question.id,
        example: question.prompt,
        due: true,
      }))
    updateStored({ words: [...words, ...newWords] })
  }

  function exportBackup() {
    try {
      const backup = createLearningBackup({ ...stored, lastIndex: currentIndex })
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `secplus-easy-en-backup-${new Date().toISOString().slice(0, 10)}.json`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBackupError(false)
      setBackupMessage('バックアップのダウンロードを開始しました。ファイルが保存されたことを確認し、安全な場所に保管してください。')
    } catch {
      setBackupError(true)
      setBackupMessage('バックアップを作成できませんでした。ブラウザーのダウンロード設定をご確認ください。')
    }
  }

  async function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setBackupError(true)
      setBackupMessage('ファイルが大きすぎます。2 MB以下のバックアップファイルを選んでください。')
      return
    }
    try {
      const parsed: unknown = JSON.parse(await file.text())
      const backup = parseLearningBackup(parsed)
      if (!backup) {
        setBackupError(true)
        setBackupMessage('バックアップ形式が正しくありません。このアプリで書き出したJSONファイルを選んでください。')
        return
      }
      if (!window.confirm(`バックアップ（${new Date(backup.exportedAt).toLocaleString('ja-JP')}）を復元します。現在の学習データは置き換わります。続けますか？`)) return
      const restoredIndex = Math.min(backup.data.lastIndex, Math.max(questions.filter((question) => question.versions.includes(backup.data.version)).length - 1, 0))
      setStored({ ...backup.data, lastIndex: restoredIndex })
      setCurrentIndex(restoredIndex)
      setAnswer(null)
      setBackupError(false)
      setBackupMessage('バックアップを復元しました。')
    } catch {
      setBackupError(true)
      setBackupMessage('JSONを読み込めませんでした。ファイルが破損していないか確認してください。')
    }
  }

  function launchMock() {
    setMockAnswers({})
    setMockFlags([])
    setMockIndex(0)
    setStruckOut([])
    setMockDurations({})
    setMockTime(mockMinutes * 60)
    setMockExpired(false)
    mockStartedAt.current = new Date().toISOString()
    mockRecordSaved.current = false
    setMockStage('exam')
  }

  function navigateMock(index: number) {
    setMockIndex(index)
    if (mockStage === 'review') {
      setMockStage('exam')
    }
  }

  function finishMock() {
    if (mockRecordSaved.current) return
    mockRecordSaved.current = true
    const record: MockExamRecord = {
      id: `${Date.now()}-${mockStartedAt.current}`,
      version,
      minutes: mockMinutes,
      dictionary: mockDictionary,
      startedAt: mockStartedAt.current,
      finishedAt: new Date().toISOString(),
      answers: mockAnswers,
      flags: mockFlags,
      durations: mockDurations,
    }
    updateStored({ mockExams: [...stored.mockExams, record] })
    setMockStage('result')
  }

  function openMockReview() {
    setMockStage('review')
  }

  const latestAnswers = versionQuestions.map((question) => latestFor(answers, question.id)).filter((item): item is AnswerRecord => Boolean(item))
  const correctCount = latestAnswers.filter((item) => item.correct).length
  const accuracy = latestAnswers.length ? Math.round((correctCount / latestAnswers.length) * 100) : 0
  const reviewCount = new Set([
    ...flags,
    ...answers.filter((item) => !item.correct).map((item) => item.questionId),
  ]).size
  const navItems: { id: Tab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'ホーム', icon: Home },
    { id: 'practice', label: '演習', icon: GraduationCap },
    { id: 'vocabulary', label: '単語帳', icon: BookOpen },
    { id: 'mock', label: '模擬試験', icon: Clock3 },
  ]

  return (
    <div className={`app-shell ${contrast ? 'high-contrast' : ''} text-${fontSize}`}>
      <a className="skip-link" href="#main-content">メインコンテンツへスキップ</a>
      <header className="topbar">
        <button className="brand" onClick={() => setTab('home')} aria-label="ホームへ">
          <span className="brand-mark"><ShieldCheck size={23} strokeWidth={2.2} /></span>
          <span className="brand-copy"><strong>SecPlus <span>Easy English</span></strong><small>英語で、セキュリティを学ぼう。</small></span>
        </button>
        <div className="top-controls">
          <label className="control-select"><span className="sr-only">文字サイズ</span>
            <Settings2 size={15} aria-hidden="true" />
            <select aria-label="文字サイズ" value={fontSize} onChange={(event) => updateStored({ fontSize: event.target.value as FontSize })}>
              <option value="normal">文字 標準</option><option value="large">文字 大</option><option value="largest">文字 特大</option>
            </select>
          </label>
          <button className={`icon-button contrast-toggle ${contrast ? 'is-on' : ''}`} onClick={() => updateStored({ contrast: !contrast })} aria-pressed={contrast} aria-label="ハイコントラストモード">
            <Moon size={17} /><span>コントラスト</span>
          </button>
        </div>
      </header>

      <div className="app-layout">
        <aside className="sidebar">
          <div className="side-label">LEARN</div>
          <nav aria-label="メインナビゲーション">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button key={id} className={`nav-item ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
                <Icon size={19} /><span>{label}</span>
                {id === 'vocabulary' && words.length > 0 && <span className="nav-count">{words.length}</span>}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="streak-card">
              <div className="streak-icon"><Sparkles size={17} /></div>
              <div><strong>{latestAnswers.length ? `${latestAnswers.length}問に挑戦` : '今日から始めよう'}</strong><span>小さな一歩が力になる</span></div>
            </div>
            <p className="side-version">SECURITY+ <b>{version}</b></p>
          </div>
        </aside>

        <main id="main-content" className="main-content">
          {tab === 'home' && (
            <HomeScreen
              version={version} support={support} questions={versionQuestions} answers={answers}
              reviewCount={reviewCount} accuracy={accuracy} latestCount={latestAnswers.length}
              mockExams={stored.mockExams}
              onVersion={changeVersion} onSupport={(value) => updateStored({ support: value })}
              onResume={() => {
                const lastQuestion = versionQuestions[stored.lastIndex]
                const lastWasAnswered = lastQuestion && latestFor(answers, lastQuestion.id)
                beginPractice(Math.min(stored.lastIndex + (lastWasAnswered ? 1 : 0), Math.max(versionQuestions.length - 1, 0)))
              }}
              onReview={() => beginPractice(0, true)} onStart={() => beginPractice(0)}
              onQuestionPractice={(id) => beginPractice(Math.max(0, versionQuestions.findIndex((question) => question.id === id)))}
              onExport={exportBackup} onImport={() => importInput.current?.click()}
              backupMessage={backupMessage} backupError={backupError} storageMessage={storageMessage}
            />
          )}
          {tab === 'practice' && (
            <PracticeScreen
              question={currentQuestion} questions={practiceQuestions} index={currentIndex} answer={answer}
              flags={flags} support={support} view={questionView} shownHints={shownHints}
              onView={setQuestionView} onFlag={toggleFlag} onAnswer={submitAnswer} onSpeak={speak}
              onHint={(id) => setShownHints((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])}
              onSaveWords={saveQuestionWords} onOpenWord={(term) => {
                const item = currentQuestion?.vocabulary.find((entry) => entry.term === term)
                if (item && currentQuestion) setWordPopup({ ...item, questionId: currentQuestion.id, example: currentQuestion.prompt, due: true })
              }}
              onPrevious={() => goToPractice(Math.max(0, currentIndex - 1))}
              onNext={() => currentIndex + 1 < practiceQuestions.length ? goToPractice(currentIndex + 1) : setTab('home')}
              onBack={() => setTab('home')}
            />
          )}
          {tab === 'vocabulary' && (
            <VocabularyScreen
                words={words} library={vocabularyLibrary} filter={wordFilter} flashcardIndex={flashcardIndex}
              onFilter={setWordFilter} onSpeak={speak} dialogRef={dialogRef}
                onSaveWord={(word) => {
                  if (!words.some((item) => item.term === word.term)) updateStored({ words: [...words, { ...word, due: true }] })
                }}
                onToggleDue={(term) => updateStored({ words: words.map((word) => word.term === term ? { ...word, due: !word.due } : word) })}
              onFlashcard={setFlashcardIndex}
            />
          )}
          {tab === 'mock' && (
            <MockScreen
              stage={mockStage} questions={versionQuestions} minutes={mockMinutes} dictionary={mockDictionary}
              time={mockTime} showTimer={showTimer} answers={mockAnswers} flags={mockFlags} index={mockIndex}
              question={mockQuestion} struckOut={struckOut} version={version}
              onMinutes={setMockMinutes} onDictionary={setMockDictionary} onLaunch={launchMock}
              onShowTimer={setShowTimer} onAnswer={(id, choice) => {
                if (!mockExpired && mockTime > 0) setMockAnswers((current) => ({ ...current, [id]: choice }))
              }}
              onFlag={(id) => setMockFlags((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
              onIndex={navigateMock} onStrike={(id) => setStruckOut((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
              onReview={openMockReview} onFinish={() => {
                const unanswered = versionQuestions.length - Object.keys(mockAnswers).length
                if (unanswered > 0 && !window.confirm(`${unanswered} 問が未回答です。試験を終了して採点しますか？`)) return
                finishMock()
              }} onRestart={() => setMockStage('setup')}
              onPracticeWrong={() => {
                const wrongIds = versionQuestions.filter((item) => mockAnswers[item.id] && mockAnswers[item.id] !== item.answer).map((item) => item.id)
                updateStored({ flags: [...new Set([...flags, ...wrongIds])] })
                setMockStage('setup')
                setTab('practice')
                setReviewOnly(true)
                setCurrentIndex(0)
                setAnswer(null)
                setStartedAt(Date.now())
                setQuestionView('original')
              }}
              onSpeak={speak} durations={mockDurations} expired={mockExpired}
              onOpenWord={(term) => {
                const item = mockQuestion?.vocabulary.find((entry) => entry.term === term)
                if (item && mockQuestion) setWordPopup({ ...item, questionId: mockQuestion.id, example: mockQuestion.prompt, due: true })
              }}
            />
          )}
          <footer className="site-footer">{disclaimer}</footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="メインナビゲーション">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
            <Icon size={19} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <input ref={importInput} className="sr-only" type="file" accept="application/json,.json" onChange={importBackup} aria-label="学習データのバックアップファイルを選択" />
      {wordPopup && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setWordPopup(null) }}>
        <section ref={dialogRef} className="word-modal" role="dialog" aria-modal="true" aria-labelledby="word-title" tabIndex={-1}>
          <button className="modal-close" onClick={() => setWordPopup(null)} aria-label="閉じる"><X size={19} /></button>
          <span className="eyebrow">IMPORTANT WORD</span>
          <h2 id="word-title">{wordPopup.term}</h2>
          <p className="pronunciation">/{wordPopup.pronunciation}/ <button className="inline-speak" onClick={() => speak(wordPopup.term)} aria-label="発音を聞く"><Volume2 size={16} /></button></p>
          <p className="word-meaning">{wordPopup.meaning}</p>
          <p>{wordPopup.explanation}</p>
          <div className="word-example"><span>問題文での例</span><p>{wordPopup.example}</p></div>
          <button className="button button-primary full-button" onClick={() => {
            if (!words.some((item) => item.term === wordPopup.term)) updateStored({ words: [...words, wordPopup] })
            setWordPopup(null)
          }}><Bookmark size={16} /> 単語帳に登録する</button>
        </section>
      </div>}
    </div>
  )
}

function PageHeading({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>{children}</div>
}

function HomeScreen(props: {
  version: ExamVersion; support: SupportLevel; questions: PracticeQuestion[]; answers: AnswerRecord[]
  mockExams: MockExamRecord[]; reviewCount: number; accuracy: number; latestCount: number
  backupMessage: string; backupError: boolean; storageMessage: string
  onVersion: (version: ExamVersion) => void; onSupport: (support: SupportLevel) => void
  onResume: () => void; onReview: () => void; onStart: () => void
  onQuestionPractice: (questionId: string) => void; onExport: () => void; onImport: () => void
}) {
  const domainGroups = [...new Set(props.questions.map((question) => question.domainJa))]
  return <div className="content-wrap">
    <PageHeading eyebrow="YOUR LEARNING HUB" title="今日も一歩ずつ、合格へ。" description="英語の練習問題を解きながら、セキュリティの知識を身につけましょう。">
      <label className="version-select"><span>試験バージョン</span><select value={props.version} onChange={(event) => props.onVersion(event.target.value as ExamVersion)}><option>SY0-701</option><option>SY0-801</option></select><ChevronDown size={16} /></label>
    </PageHeading>
    <section className="welcome-card">
      <div className="welcome-copy">
        <span className="welcome-chip"><Sparkles size={13} /> YOUR NEXT STEP</span>
        <h2>英語で学ぶから、<br /><span>本番にも強くなる。</span></h2>
        <p>問題をひとつ解いてみましょう。わからない単語も、ていねいにサポートします。</p>
        <div className="welcome-actions">
          <button className="button button-primary" onClick={props.latestCount ? props.onResume : props.onStart}><ArrowRight size={17} />{props.latestCount ? '前回の続きから演習' : '演習をはじめる'}</button>
          <button className="button button-ghost" onClick={props.onReview} disabled={!props.reviewCount}><RotateCcw size={16} />間違い・フラグを復習<span className="action-count">{props.reviewCount}</span></button>
        </div>
      </div>
      <div className="welcome-art" aria-hidden="true">
        <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
        <div className="art-shield"><ShieldCheck size={69} strokeWidth={1.4} /></div>
        <span className="float-pill pill-mfa">MFA <Check size={13} /></span>
        <span className="float-pill pill-secure"><span></span>SECURE</span>
        <span className="float-pill pill-lock">✳</span>
      </div>
      <div className="welcome-decoration">01 <span>—</span> 02</div>
    </section>
    <div className="stats-row">
      <div className="stat-card"><span className="stat-icon violet"><ListChecks size={19} /></span><div><span>回答した問題</span><strong>{props.latestCount}<small> / {props.questions.length}</small></strong></div><div className="stat-track"><i style={{ width: `${props.questions.length ? Math.min(100, props.latestCount / props.questions.length * 100) : 0}%` }} /></div></div>
      <div className="stat-card"><span className="stat-icon mint"><Check size={19} /></span><div><span>正答率</span><strong>{props.accuracy}<small>%</small></strong></div><div className="stat-track mint-track"><i style={{ width: `${props.accuracy}%` }} /></div></div>
      <div className="stat-card"><span className="stat-icon amber"><Bookmark size={19} /></span><div><span>復習リスト</span><strong>{props.reviewCount}<small> 問</small></strong></div><div className="stat-caption">{props.reviewCount ? '復習して定着させよう' : '復習する問題はありません'}</div></div>
    </div>
    <div className="dashboard-grid">
      <section className="panel progress-panel">
        <div className="section-title"><div><p className="eyebrow">YOUR PROGRESS</p><h2>ドメイン別の進捗</h2></div><span className="mini-pill">{props.version}</span></div>
        {domainGroups.map((domain) => {
          const subset = props.questions.filter((question) => question.domainJa === domain)
          const completed = subset.map((question) => latestFor(props.answers, question.id)).filter(Boolean)
          const correct = completed.filter((item) => item?.correct).length
          const value = completed.length ? Math.round((correct / completed.length) * 100) : 0
          const completion = Math.round((completed.length / subset.length) * 100)
          return <div className="domain-row" key={domain}>
            <div className="domain-label"><span>{domain}</span><b>{completed.length ? `${value}%` : '未挑戦'}</b></div>
            <div className="progress-track"><span style={{ width: `${completion}%` }} /></div>
            <p>{completed.length} / {subset.length} 問回答 · 正答 {completed.length ? `${value}%` : '—'}</p>
          </div>
        })}
        <div className="panel-note"><CircleHelp size={15} />問題を解くと、ドメイン別の進捗がここに表示されます。</div>
      </section>
      <section className="panel support-panel">
        <div className="section-title"><div><p className="eyebrow">ENGLISH SUPPORT</p><h2>自分に合ったサポート</h2></div><span className="support-spark"><Sparkles size={18} /></span></div>
        <p className="support-intro">英語のレベルに合わせて、ヒントの量を選べます。</p>
        <div className="support-options" role="radiogroup" aria-label="英語サポートレベル">
          {([
            ['beginner', '初級', '和訳・構文ガイドON', 'おすすめ'],
            ['intermediate', '中級', '単語辞書のみ', ''],
            ['exam', '本番', '英語のみ', ''],
          ] as const).map(([id, title, sub, badge]) => <button key={id} className={`support-option ${props.support === id ? 'selected' : ''}`} role="radio" aria-checked={props.support === id} onClick={() => props.onSupport(id)}>
            <span className="radio-dot"></span><span className="support-option-copy"><b>{title}</b><small>{sub}</small></span>{badge && <span className="recommended">{badge}</span>}
          </button>)}
        </div>
        <div className="tip-card"><span>✦</span><p><b>英語に慣れるコツ</b><br />まずは構文の区切りに注目。短いフレーズから読み取ってみましょう。</p></div>
      </section>
    </div>
    <section className="panel question-history-panel">
      <div className="section-title"><div><p className="eyebrow">QUESTION HISTORY</p><h2>問題ごとの学習履歴</h2></div><span className="mini-pill">{props.questions.length} 問</span></div>
      <div className="question-history-list">{props.questions.map((question) => {
        const history = props.answers.filter((record) => record.questionId === question.id)
        const latest = history.at(-1)
        return <article className="question-history-row" key={question.id}>
          <div className={`history-status ${latest ? latest.correct ? 'good' : 'needs-work' : 'not-started'}`} aria-label={latest ? latest.correct ? '最新の回答は正解' : '最新の回答は不正解' : '未挑戦'}>
            {latest ? latest.correct ? <Check size={15} /> : <RotateCcw size={14} /> : <CircleHelp size={15} />}
          </div>
          <div className="question-history-copy"><b>{question.domainJa} · {question.intent} · {question.contentReviewStatus === 'reviewed' ? '確認済み' : '未確認'}</b><span>{question.prompt}</span>
            {history.length > 0 && <details><summary>{history.length} 回の回答履歴</summary>{history.slice().reverse().map((record, index) => <p key={`${record.answeredAt}-${index}`}>{new Date(record.answeredAt).toLocaleString('ja-JP')} · {record.correct ? '正解' : `不正解（回答 ${record.answer}）`} · {record.seconds} 秒</p>)}</details>}
          </div>
          <div className="history-result">{latest ? <><b className={latest.correct ? 'correct-text' : 'incorrect-text'}>{latest.correct ? '正解' : '復習'} · {history.length} 回</b><span>{new Date(latest.answeredAt).toLocaleDateString('ja-JP')}</span></> : <b>未挑戦</b>}</div>
          <button className="history-action" onClick={() => props.onQuestionPractice(question.id)} aria-label={`${question.id} を演習する`}>{latest ? 'もう一度' : '演習する'}<ArrowRight size={14} /></button>
        </article>
      })}</div>
      {props.mockExams.length > 0 && <div className="mock-history"><h3>模擬試験の記録</h3>{props.mockExams.slice().reverse().slice(0, 3).map((exam) => {
        const correct = Object.entries(exam.answers).filter(([id, choice]) => questions.some((question) => question.id === id && question.answer === choice)).length
        const total = questions.filter((question) => question.versions.includes(exam.version)).length
        return <p key={exam.id}><span>{new Date(exam.finishedAt).toLocaleString('ja-JP')} · {exam.version} · {exam.minutes}分</span><b>{correct} / {total} 問正解</b></p>
      })}</div>}
    </section>
    <section className="panel backup-panel">
      <div><p className="eyebrow">BACKUP & SETTINGS</p><h2>学習データのバックアップ</h2><p>回答履歴・フラグ・単語帳・設定をJSONファイルに保存できます。別のブラウザーで使うときや、データを復元するときにご利用ください。</p></div>
      <div className="backup-actions"><button className="button button-secondary" onClick={props.onExport}><ArrowRight size={15} />バックアップを書き出す</button><button className="button button-outline" onClick={props.onImport}><RotateCcw size={15} />バックアップを復元</button></div>
      {(props.backupMessage || props.storageMessage) && <div className={`backup-message ${props.backupError || props.storageMessage ? 'error' : ''}`} role={props.backupError || props.storageMessage ? 'alert' : 'status'} aria-live="polite">{props.storageMessage || props.backupMessage}</div>}
      <p className="backup-disclaimer">{disclaimer}</p>
    </section>
  </div>
}

function HighlightedText({ question, text, onOpenWord }: { question: PracticeQuestion; text: string; onOpenWord: (term: string) => void }) {
  const sortedWords = [...question.vocabulary].sort((a, b) => b.term.length - a.term.length)
  const evidencePhrases = question.explanation.evidence.split(' · ')
  const targets = [...evidencePhrases, question.intent, ...sortedWords.map((item) => item.term)]
  if (!targets.length) return <>{text}</>
  const expression = new RegExp(`\\b(${targets.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi')
  return <>{text.split(expression).map((part, index) => {
    const entry = sortedWords.find((item) => item.term.toLowerCase() === part.toLowerCase())
    const isEvidence = evidencePhrases.some((phrase) => phrase.toLowerCase() === part.toLowerCase())
    if (part.toUpperCase() === question.intent) return <mark className="intent-mark" key={`${part}-${index}`}>{part}</mark>
    if (isEvidence) return <mark className="evidence-mark" key={`${part}-${index}`}>{part}</mark>
    return entry ? <button className="vocab-inline" key={`${part}-${index}`} onClick={() => onOpenWord(entry.term)} aria-label={`${part} の意味を表示`}>{part}</button> : <span key={index}>{part}</span>
  })}</>
}

function PracticeScreen(props: {
  question?: PracticeQuestion; questions: PracticeQuestion[]; index: number; answer: AnswerOption['id'] | null
  flags: string[]; support: SupportLevel; view: QuestionView; shownHints: string[]
  onView: (view: QuestionView) => void; onFlag: (id: string) => void; onAnswer: (choice: AnswerOption['id']) => void
  onSpeak: (text: string) => void; onHint: (id: string) => void; onSaveWords: (question: PracticeQuestion) => void
  onOpenWord: (term: string) => void; onPrevious: () => void; onNext: () => void; onBack: () => void
}) {
  const question = props.question
  if (!question) return <div className="content-wrap"><PageHeading eyebrow="PRACTICE" title="復習問題はありません" description="間違えた問題やフラグを付けた問題ができると、ここに表示されます。" /><button className="button button-primary" onClick={props.onBack}><ArrowLeft size={16} />ホームへ戻る</button></div>
  const isAnswered = props.answer !== null
  const showTranslation = props.view === 'translation' && props.support !== 'exam'
  const renderPrompt = (text: string) => props.support === 'exam'
    ? text
    : <HighlightedText question={question} text={text} onOpenWord={props.onOpenWord} />
  return <div className="content-wrap practice-wrap">
    <div className="practice-topline"><button className="back-link" onClick={props.onBack}><ArrowLeft size={16} />学習ハブ</button><span className="practice-type">{props.questions.length === 0 ? '復習' : 'PRACTICE MODE'} <b>{props.index + 1} <i>/</i> {props.questions.length}</b></span></div>
    <div className="practice-progress"><span style={{ width: `${((props.index + 1) / props.questions.length) * 100}%` }} /></div>
    <section className="question-card">
      <div className="question-toolbar">
        <div className="view-tabs" role="group" aria-label="問題の表示方法">
          {([
            ['original', '原文のみ'],
            ['structure', '構文分解'],
            ['translation', '和訳表示'],
          ] as [QuestionView, string][]).map(([id, label]) => {
          const unavailable = id !== 'original' && props.support !== 'beginner'
          return <button key={id} onClick={() => props.onView(id)} className={props.view === id ? 'active' : ''} aria-pressed={props.view === id} disabled={unavailable}>{label}</button>
          })}
        </div>
        <div className="question-actions">
          <button className="toolbar-button" onClick={() => props.onSpeak(question.prompt)} aria-label="問題文を英語で読み上げる"><Volume2 size={16} /><span>読み上げ</span></button>
          <button className={`toolbar-button flag-button ${props.flags.includes(question.id) ? 'flagged' : ''}`} onClick={() => props.onFlag(question.id)} aria-pressed={props.flags.includes(question.id)}><Flag size={16} /><span>{props.flags.includes(question.id) ? '見直しに登録済み' : 'あとで見直す'}</span></button>
        </div>
      </div>
      <div className="question-body">
        <div className="question-meta"><span className="intent-badge"><span></span>{question.intent}</span><span className="domain-tag">{question.domainJa}</span><span className="draft-tag" title={question.versionAlignmentNote}>{reviewLabel(question)}</span></div>
        {props.view === 'structure' && props.support !== 'exam' ? <div className="structure-block">
          <div className="structure-part situation"><small>① 状況</small><p>{renderPrompt(question.segments.situation)}</p></div>
          <div className="structure-part problem"><small>② トラブル内容</small><p>{renderPrompt(question.segments.problem)}</p></div>
          <div className="structure-part prompt"><small>③ 質問・キーワード</small><p>{renderPrompt(question.segments.prompt)}</p></div>
        </div> : <p className="question-prompt">{renderPrompt(question.prompt)}</p>}
        {showTranslation && <div className="translation-box"><span>日本語訳</span><p>{question.translation}</p></div>}
        {props.support !== 'exam' && <p className="word-help"><CircleHelp size={14} />下線のある単語をタップすると意味を確認できます</p>}
      </div>
    </section>
    <section className="answer-section">
      <div className="answer-heading"><div><p className="eyebrow">CHOOSE YOUR ANSWER</p><h2>最も適切な答えを選んでください</h2></div><span>1つ選択</span></div>
      <div className="answer-list">
        {question.options.map((option) => {
          const chosen = props.answer === option.id
          const isCorrectOption = option.id === question.answer
          const stateClass = isAnswered && isCorrectOption ? 'correct' : isAnswered && chosen ? 'incorrect' : ''
          const hintShown = props.shownHints.includes(option.id)
          return <div key={option.id} className={`answer-option ${stateClass} ${chosen ? 'chosen' : ''}`}>
            <button className="answer-select" onClick={() => props.onAnswer(option.id)} disabled={isAnswered} aria-label={`選択肢 ${option.id}: ${option.text}`}>
              <span className="answer-letter">{isAnswered && isCorrectOption ? <Check size={17} /> : option.id}</span>
              <span className="answer-copy">{option.text}{hintShown && props.support !== 'exam' && <small className="answer-hint">{option.translation}</small>}</span>
              {chosen && <span className="choice-indicator">{isCorrectOption ? '正解' : 'あなたの回答'}</span>}
            </button>
            {props.support !== 'exam' && <button className={`hint-button ${hintShown ? 'is-open' : ''}`} onClick={() => props.onHint(option.id)} aria-expanded={hintShown} aria-label={`選択肢 ${option.id} の和訳ヒント`}>
              {hintShown ? <EyeOff size={16} /> : <Eye size={16} />}<span>{hintShown ? 'ヒントを隠す' : '和訳ヒント'}</span>
            </button>}
          </div>
        })}
      </div>
    </section>
    {isAnswered && <section className={`explanation-card ${props.answer === question.answer ? 'is-correct' : 'is-incorrect'}`} aria-live="polite">
      <div className="result-banner" role="status" aria-live="polite"><span className="result-icon">{props.answer === question.answer ? <Check size={20} /> : <X size={20} />}</span><div><b>{props.answer === question.answer ? '正解です！よくできました。' : 'おしい！答えを確認してみましょう。'}</b><small>正解は {question.answer} です</small></div></div>
      <div className="explanation-content">
        <h3>ポイントを3行で</h3>
        <ol>{question.explanation.summary.map((line, index) => <li key={index}><span>{index + 1}</span>{line}</li>)}</ol>
        <div className="evidence-box"><span>ANSWER CLUE <b>決め手の英語</b></span><p>“{question.explanation.evidence}”</p></div>
        <div className="elimination-heading"><h3>選択肢をチェック</h3><span>消去法で考える</span></div>
        <div className="elimination-list">{question.options.map((option) => <div key={option.id} className={option.id === question.answer ? 'is-answer' : ''}><b>{option.id}</b><p><strong>{option.translation}</strong><span>{option.elimination}</span></p>{option.id === question.answer && <Check size={16} />}</div>)}</div>
        <div className="explanation-actions"><button className="button button-secondary" onClick={() => props.onSaveWords(question)}><Bookmark size={16} />重要単語を単語帳に登録</button><button className="button button-primary" onClick={props.onNext}>{props.index + 1 < props.questions.length ? '次の問題へ' : '学習ハブへ戻る'}<ArrowRight size={16} /></button></div>
      </div>
    </section>}
    {!isAnswered && <div className="practice-bottom"><span>自分のペースで大丈夫。落ち着いて考えてみよう。</span><div className="pager-buttons"><button className="button button-outline" onClick={props.onPrevious} disabled={props.index === 0}><ArrowLeft size={16} />前の問題</button><button className="button button-outline" onClick={props.onNext}>{props.index + 1 < props.questions.length ? 'スキップ' : '終了'}<ArrowRight size={16} /></button></div></div>}
  </div>
}

function VocabularyScreen(props: {
  words: SavedWord[]; library: SavedWord[]; filter: 'all' | 'due'; flashcardIndex: number | null
  onFilter: (filter: 'all' | 'due') => void; onSpeak: (text: string) => void
  onToggleDue: (term: string) => void; onFlashcard: (index: number | null) => void
  onSaveWord: (word: SavedWord) => void
  dialogRef: Ref<HTMLElement>
}) {
  const visibleWords = props.library
    .map((word) => props.words.find((saved) => saved.term === word.term) ?? word)
    .filter((word) => props.filter === 'all' || (props.words.some((saved) => saved.term === word.term) && word.due))
  const flashWord = props.flashcardIndex === null ? undefined : visibleWords[props.flashcardIndex]
  return <div className="content-wrap">
    <PageHeading eyebrow="MY VOCABULARY" title="単語・構文帳" description="問題で出会った大切な単語を、自分のペースで復習しましょう。">
      <button className="button button-primary" onClick={() => visibleWords.length && props.onFlashcard(0)} disabled={!visibleWords.length}><RotateCcw size={16} />フラッシュカード</button>
    </PageHeading>
    <div className="vocab-overview">
      <div className="vocab-summary"><span className="vocab-summary-icon"><BookOpen size={22} /></span><div><span>登録した単語</span><strong>{props.words.length}<small> words</small></strong></div></div>
      <div className="vocab-summary"><span className="vocab-summary-icon review"><Sparkles size={21} /></span><div><span>要復習</span><strong>{props.words.filter((word) => word.due).length}<small> words</small></strong></div></div>
      <div className="vocab-summary-note">今日もひとつ、覚えてみよう。<span>✦</span></div>
    </div>
    <section className="panel vocab-panel">
      <div className="vocab-toolbar"><div><p className="eyebrow">WORD COLLECTION</p><h2>単語・構文帳 <span>{visibleWords.length}</span></h2></div>
        <div className="vocab-filters" role="group" aria-label="単語の絞り込み"><button className={props.filter === 'all' ? 'active' : ''} onClick={() => props.onFilter('all')}>すべて <b>{props.library.length}</b></button><button className={props.filter === 'due' ? 'active' : ''} onClick={() => props.onFilter('due')}>要復習 <b>{props.words.filter((word) => word.due).length}</b></button></div>
      </div>
      {visibleWords.length ? <div className="word-list">{visibleWords.map((word) => <article className="word-row" key={word.term}>
        <div className="word-letter">{word.term.charAt(0).toUpperCase()}</div><div className="word-main"><div className="word-title-line"><h3>{word.term}</h3><button className="inline-speak" onClick={() => props.onSpeak(word.term)} aria-label={`${word.term} の発音を聞く`}><Volume2 size={16} /></button></div><span className="pronunciation">{word.pronunciation}</span><p className="word-definition">{word.meaning}</p><details className="word-details"><summary>問題での例文と解説</summary><p className="example-text">{word.example}</p><p>{word.explanation}</p></details></div>{props.words.some((saved) => saved.term === word.term) ? <button className={`due-button ${word.due ? 'due' : ''}`} onClick={() => props.onToggleDue(word.term)} aria-pressed={word.due} aria-label={`${word.term} を${word.due ? '覚えた' : '要復習にする'}`}>{word.due ? '覚えた' : '要復習にする'}</button> : <button className="due-button" onClick={() => props.onSaveWord(word)}>単語帳に登録</button>}
      </article>)}</div> : <div className="empty-vocab"><span><BookOpen size={28} /></span><h3>{props.filter === 'due' ? '復習する単語はありません' : '単語帳はまだ空です'}</h3><p>演習の解説から「重要単語を単語帳に登録」を押すと、ここに追加されます。</p></div>}
    </section>
    {flashWord && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onFlashcard(null) }}><section ref={props.dialogRef} className="flashcard-modal" role="dialog" aria-modal="true" aria-label="単語フラッシュカード" tabIndex={-1}><button className="modal-close" onClick={() => props.onFlashcard(null)} aria-label="閉じる"><X size={19} /></button><span className="eyebrow">FLASH CARD · {props.flashcardIndex! + 1} / {visibleWords.length}</span><h2>{flashWord.term}</h2><p className="pronunciation">{flashWord.pronunciation}</p><p className="flash-meaning">{flashWord.meaning}</p><p>{flashWord.explanation}</p><button className="button button-secondary" onClick={() => props.onSpeak(flashWord.term)}><Volume2 size={16} />発音を聞く</button><div className="flashcard-controls"><button className="button button-outline" onClick={() => props.onFlashcard(props.flashcardIndex! === 0 ? visibleWords.length - 1 : props.flashcardIndex! - 1)}><ArrowLeft size={16} />前へ</button><button className="button button-primary" onClick={() => props.onFlashcard((props.flashcardIndex! + 1) % visibleWords.length)}>次のカード<ArrowRight size={16} /></button></div></section></div>}
  </div>
}

function MockScreen(props: {
  stage: MockStage; questions: PracticeQuestion[]; minutes: number; dictionary: boolean; time: number
  showTimer: boolean; answers: Record<string, AnswerOption['id']>; flags: string[]; index: number; expired: boolean
  question?: PracticeQuestion; struckOut: string[]; version: ExamVersion
  durations: Record<string, number>
  onMinutes: (minutes: number) => void; onDictionary: (value: boolean) => void; onLaunch: () => void
  onShowTimer: (show: boolean) => void; onAnswer: (id: string, choice: AnswerOption['id']) => void
  onFlag: (id: string) => void; onIndex: (index: number) => void; onStrike: (id: string) => void
  onReview: () => void; onFinish: () => void; onRestart: () => void; onPracticeWrong: () => void
  onSpeak: (text: string) => void; onOpenWord: (term: string) => void
}) {
  const correct = props.questions.filter((question) => props.answers[question.id] === question.answer).length
  const incorrect = props.questions.filter((question) => props.answers[question.id] !== undefined && props.answers[question.id] !== question.answer).length
  const midpoint = Math.ceil(props.questions.length / 2)
  const firstHalf = props.questions.slice(0, midpoint)
  const secondHalf = props.questions.slice(midpoint)
  const halfAccuracy = (items: PracticeQuestion[]) => items.length
    ? Math.round(items.filter((question) => props.answers[question.id] === question.answer).length / items.length * 100)
    : null
  const averageTime = (items: PracticeQuestion[]) => {
    const measured = items.map((question) => props.durations[question.id] ?? 0).filter((seconds) => seconds > 0)
    return measured.length ? Math.round(measured.reduce((sum, seconds) => sum + seconds, 0) / measured.length) : null
  }
  if (props.stage === 'setup') return <div className="content-wrap">
    <PageHeading eyebrow="MOCK EXAM" title="本番に近い環境で、力試し。" description="時間を意識して解く練習で、試験当日の自信につなげましょう。"><span className="exam-tag"><ShieldCheck size={15} />{props.version}</span></PageHeading>
    <div className="mock-setup-grid">
      <section className="panel mock-config"><div className="section-title"><div><p className="eyebrow">01 · TIME LIMIT</p><h2>制限時間を選ぶ</h2></div><Clock3 size={21} /></div><p className="mock-help">本番の時間配分、またはゆっくり練習を選べます。</p><div className="time-options" role="radiogroup" aria-label="模擬試験の制限時間">{[[90, '本番ペース', '90分換算'], [120, 'ゆっくり練習', '120分換算']].map(([minutes, label, detail]) => <button key={minutes} className={`time-option ${props.minutes === minutes ? 'selected' : ''}`} role="radio" aria-checked={props.minutes === minutes} onClick={() => props.onMinutes(Number(minutes))}><span className="radio-dot"></span><span><b>{label}</b><small>{detail}</small></span><strong>{minutes}<small> min</small></strong></button>)}</div></section>
      <section className="panel mock-config"><div className="section-title"><div><p className="eyebrow">02 · SUPPORT MODE</p><h2>サポートモード</h2></div><Settings2 size={21} /></div><p className="mock-help">本番に近づけるか、単語を確認しながら進めるか選択。</p><div className="mock-mode-list"><button className={`mock-mode ${props.dictionary ? 'selected' : ''}`} onClick={() => props.onDictionary(true)}><span className="radio-dot"></span><span><b>リハーサル</b><small>単語辞書あり</small></span><BookOpen size={19} /></button><button className={`mock-mode ${!props.dictionary ? 'selected' : ''}`} onClick={() => props.onDictionary(false)}><span className="radio-dot"></span><span><b>本番完全再現</b><small>辞書なし・英語のみ</small></span><ShieldCheck size={19} /></button></div></section>
    </div>
    <div className="mock-start-panel"><div className="mock-start-icon"><GraduationCap size={26} /></div><div><b>準備ができたらスタート</b><span>{props.questions.length}問 · 制限時間 {props.minutes}分</span></div><button className="button button-primary" onClick={props.onLaunch}>模擬試験を開始 <ArrowRight size={17} /></button></div>
    <div className="notice-box"><CircleHelp size={17} /><p><b>サンプル問題について</b><br />現在はオリジナルのMFA・フィッシング例題を収録しています。表示される試験バージョンとの対応は未確認のため、公式問題・出題範囲の保証ではありません。短いサンプル試験の得点を本番スコアとして解釈しないでください。</p></div>
  </div>

  if (props.stage === 'exam' && props.question) return <div className="content-wrap mock-exam-wrap">
    <div className="mock-exam-header"><div><p className="eyebrow">MOCK EXAM · {props.version}</p><h1>模擬試験</h1></div><div className="mock-timer"><span><Clock3 size={17} />残り時間</span><strong aria-hidden="true">{props.showTimer ? formatTime(props.time) : '••:••:••'}</strong><span className="sr-only" aria-live="polite" aria-atomic="true">{props.showTimer ? `残り約 ${Math.ceil(props.time / 60)} 分` : 'タイマーを非表示中'}</span><button onClick={() => props.onShowTimer(!props.showTimer)} aria-label={props.showTimer ? 'タイマーを隠す' : 'タイマーを表示'} aria-pressed={!props.showTimer}>{props.showTimer ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></div>
    <div className="mock-exam-layout"><aside className="mock-question-nav"><b>問題一覧</b><span>{Object.keys(props.answers).length} / {props.questions.length} 回答済み</span><div className="mock-number-grid">{props.questions.map((question, index) => <button key={question.id} className={`${index === props.index ? 'current' : ''} ${props.answers[question.id] ? 'answered' : ''} ${props.flags.includes(question.id) ? 'flagged' : ''}`} onClick={() => props.onIndex(index)} aria-label={`問題 ${index + 1}${props.answers[question.id] ? '、解答済み' : '、未回答'}${props.flags.includes(question.id) ? '、フラグ付き' : ''}`}>{index + 1}{props.flags.includes(question.id) && <Flag size={10} />}</button>)}</div><div className="status-legend"><span>● 解答済み</span><span>○ 未回答</span><span>⚑ フラグ</span></div><button className="button button-outline full-button" onClick={props.onReview}><ListChecks size={16} />見直し一覧へ</button></aside>
      <section className="mock-question-panel"><div className="mock-q-top"><span>QUESTION {props.index + 1} <i>/</i> {props.questions.length}</span><button className={`toolbar-button ${props.flags.includes(props.question.id) ? 'flagged' : ''}`} onClick={() => props.onFlag(props.question!.id)} aria-pressed={props.flags.includes(props.question.id)}><Flag size={16} />{props.flags.includes(props.question.id) ? 'フラグ解除' : 'あとで見直す'}</button></div>
        <p className="mock-draft-note">オリジナル練習問題 · 試験範囲との対応は未確認</p>
        <p className="mock-prompt">{props.dictionary ? <HighlightedText question={props.question} text={props.question.prompt} onOpenWord={props.onOpenWord} /> : props.question.prompt}</p>
        {props.dictionary && <p className="mock-dictionary-note"><BookOpen size={14} />リハーサルモード：問題文の下線語と選択肢の辞書ボタンから意味を確認できます</p>}
        {props.expired && <p className="timer-expired-note" role="status">制限時間が終了しました。回答は変更できません。見直し後に採点してください。</p>}
        <div className="mock-options">{props.question.options.map((option) => {
          const optionWords = props.dictionary
            ? props.question!.vocabulary.filter((word) => new RegExp(`\\b${word.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(option.text))
            : []
          return <div className={`mock-option ${props.answers[props.question!.id] === option.id ? 'selected' : ''} ${props.struckOut.includes(`${props.question!.id}-${option.id}`) ? 'struck' : ''}`} key={option.id}>
            <button onClick={() => props.onAnswer(props.question!.id, option.id)} disabled={props.expired || props.time <= 0}><b>{option.id}</b><span>{option.text}</span>{props.answers[props.question!.id] === option.id && <Check size={16} />}</button>
            {optionWords.map((word) => <button key={word.term} className="mock-word-button" onClick={() => props.onOpenWord(word.term)} aria-label={`${word.term} の意味を表示`}><BookOpen size={14} /><span>{word.term}</span></button>)}
            <button className="strike-button" onClick={() => props.onStrike(`${props.question!.id}-${option.id}`)} aria-pressed={props.struckOut.includes(`${props.question!.id}-${option.id}`)} aria-label={`選択肢 ${option.id} を打ち消し`}>abc</button>
          </div>
        })}</div>
        <div className="mock-nav-actions"><button className="button button-outline" onClick={() => props.onIndex(Math.max(0, props.index - 1))} disabled={props.index === 0}><ArrowLeft size={16} />前の問題</button>{props.index + 1 < props.questions.length ? <button className="button button-primary" onClick={() => props.onIndex(props.index + 1)}>次の問題<ArrowRight size={16} /></button> : <button className="button button-primary" onClick={props.onReview}>回答を見直す<ListChecks size={16} /></button>}</div>
      </section>
    </div>
  </div>

  if (props.stage === 'review') return <div className="content-wrap">
    <PageHeading eyebrow="MOCK EXAM · REVIEW" title={props.expired ? '制限時間終了 · 回答を確認しよう' : '回答を見直そう'} description={props.expired ? '制限時間が終了しました。問題の確認はできますが、回答は変更できません。' : '問題番号を選ぶと回答に戻って変更できます。準備ができたら試験を終了しましょう。'}><div className="review-summary"><b>{Object.keys(props.answers).length} / {props.questions.length}</b><span>問 解答済み</span></div></PageHeading>
    <section className="panel review-panel"><div className="review-key"><span className="answered-key">✓ 解答済み</span><span className="unanswered-key">○ 未回答</span><span className="flagged-key">⚑ フラグ付き</span></div><div className="review-grid">{props.questions.map((question, index) => <button key={question.id} className={`review-cell ${props.answers[question.id] ? 'answered' : 'unanswered'} ${props.flags.includes(question.id) ? 'flagged' : ''}`} onClick={() => { props.onIndex(index); }} aria-label={`問題 ${index + 1}${props.answers[question.id] ? `、回答 ${props.answers[question.id]}` : '、未回答'}${props.flags.includes(question.id) ? '、フラグ付き' : ''}`}><span>{index + 1}</span><b>{props.answers[question.id] ? `回答 ${props.answers[question.id]}` : '未回答'}</b>{props.flags.includes(question.id) && <Flag size={14} />}</button>)}</div><div className="review-actions"><button className="button button-outline" onClick={() => props.onIndex(0)}><ArrowLeft size={16} />問題を確認</button><button className="button button-primary" onClick={props.onFinish}>試験を終了して結果を見る<ArrowRight size={16} /></button></div></section>
    <div className="notice-box"><CircleHelp size={17} /><p><b>{props.expired ? '時間切れ後は回答を変更できません' : '終了後は回答を変更できません'}</b><br />{props.expired ? '問題を確認したら結果を表示してください。' : '未回答の問題がないか確認してから、試験を終了してください。'}</p></div>
  </div>

  return <div className="content-wrap">
    <PageHeading eyebrow="MOCK EXAM · RESULTS" title="模擬試験の結果" description="今回の結果から、次に復習するポイントを見つけましょう。"><span className="exam-tag"><Check size={15} />終了</span></PageHeading>
    <section className="result-hero"><div className="score-ring" style={{ '--score': `${props.questions.length ? correct / props.questions.length * 100 : 0}%` } as React.CSSProperties}><span><b>{props.questions.length ? Math.round(correct / props.questions.length * 100) : 0}</b><small>%</small></span></div><div><span className="eyebrow">ESTIMATED RESULT</span><h2>{correct} / {props.questions.length} 問正解</h2><p>今回のサンプル問題での結果です。公式スコアを示すものではありません。</p><span className="score-caveat">※ 実際の合格判定・スコアとは異なります</span></div></section>
    <div className="result-grid"><section className="panel"><div className="section-title"><div><p className="eyebrow">KEYWORD ANALYSIS</p><h2>キーワード別の正答率</h2></div><Sparkles size={19} /></div><div className="keyword-results">{[...new Set(props.questions.flatMap((question) => question.keywords))].map((keyword) => { const related = props.questions.filter((question) => question.keywords.includes(keyword)); const score = related.filter((question) => props.answers[question.id] === question.answer).length; return <div key={keyword}><span>{keyword}</span><b>{score} / {related.length}</b><div className="progress-track"><span style={{ width: `${score / related.length * 100}%` }} /></div></div> })}</div></section>
    <section className="panel fatigue-panel"><div className="section-title"><div><p className="eyebrow">READING STAMINA</p><h2>前半・後半の比較</h2></div><Clock3 size={19} /></div>
      <p>{firstHalf.length && secondHalf.length
        ? (averageTime(secondHalf) !== null && averageTime(firstHalf) !== null && averageTime(secondHalf)! > averageTime(firstHalf)! * 1.25 && halfAccuracy(secondHalf)! < halfAccuracy(firstHalf)!
          ? '後半で時間がかかり、正答率も下がっています。短いセットで読む練習を重ねてみましょう。'
          : '前半と後半の結果を比べて、読解ペースを振り返りましょう。')
        : '問題数が少ないため、前半・後半を比較するデータが足りません。'}</p>
      <div className="split-comparison">
        <span>前半 <b>{halfAccuracy(firstHalf) === null ? '—' : `${halfAccuracy(firstHalf)}%`}</b><small>{averageTime(firstHalf) === null ? '時間 —' : `平均 ${averageTime(firstHalf)}秒`}</small></span>
        <span>後半 <b>{halfAccuracy(secondHalf) === null ? '—' : `${halfAccuracy(secondHalf)}%`}</b><small>{averageTime(secondHalf) === null ? '時間 —' : `平均 ${averageTime(secondHalf)}秒`}</small></span>
      </div><small>少数のサンプルでは参考値です。問題が増えると傾向を見つけやすくなります。</small></section></div>
    <div className="result-actions"><button className="button button-secondary" onClick={props.onPracticeWrong} disabled={incorrect === 0}><RotateCcw size={16} />{incorrect ? `間違えた問題を復習（${incorrect}）` : '復習する間違いはありません'}</button><button className="button button-primary" onClick={props.onRestart}>もう一度挑戦する<ArrowRight size={16} /></button></div>
  </div>
}

export default App
