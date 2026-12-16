import { useState } from 'react'
import type { QuizResult } from './api'
import { QUIZZES } from './data/quizzes'

interface Props {
  week: number
  result?: QuizResult
  readOnly?: boolean
  onSave: (score: number, total: number) => void
}

export default function Quiz({ week, result, readOnly, onSave }: Props) {
  const questions = QUIZZES[week] ?? []
  const [open, setOpen] = useState(false)
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [submitted, setSubmitted] = useState(false)

  if (!questions.length) return null
  const score = answers.filter((a, i) => a === questions[i].answer).length

  const start = () => { setAnswers(questions.map(() => null)); setSubmitted(false); setOpen(true) }
  const submit = () => { setSubmitted(true); onSave(score, questions.length) }

  return (
    <section className="quiz">
      <div className="quiz-head">
        <div>
          <div className="eyebrow">Week {week} self-check</div>
          <h3>{questions.length} quick questions</h3>
          {result && <p className="quiz-last">Last score: <strong>{result.score}/{result.total}</strong> on {result.at}</p>}
        </div>
        {!open && !readOnly && <button className="primary" onClick={start}>{result ? 'Retake quiz' : 'Take the quiz'}</button>}
      </div>

      {open && (
        <ol className="quiz-qs">
          {questions.map((qq, i) => (
            <li key={i}>
              <p className="quiz-q">{qq.q}</p>
              {qq.options.map((opt, j) => {
                const chosen = answers[i] === j
                const state = submitted ? (j === qq.answer ? 'right' : chosen ? 'wrong' : '') : ''
                return (
                  <label key={j} className={`quiz-opt ${chosen ? 'chosen' : ''} ${state}`}>
                    <input
                      type="radio"
                      name={`w${week}q${i}`}
                      checked={chosen}
                      disabled={submitted}
                      onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))}
                    />
                    {opt}
                  </label>
                )
              })}
              {submitted && <p className="quiz-why">{answers[i] === qq.answer ? '✓ ' : '✗ '}{qq.why}</p>}
            </li>
          ))}
        </ol>
      )}

      {open && (
        <div className="quiz-actions">
          {submitted ? (
            <>
              <strong>You scored {score}/{questions.length}.</strong>
              {score < questions.length && <span> Review the explanations, or ask the AI tutor about what you missed.</span>}
              <button className="link-btn" onClick={() => setOpen(false)}>Close</button>
            </>
          ) : (
            <>
              <button className="primary" disabled={answers.some((a) => a === null)} onClick={submit}>Check answers</button>
              <button className="link-btn" onClick={() => setOpen(false)}>Cancel</button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
