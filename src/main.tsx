import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  CircleHelp,
  RotateCcw,
  Check,
  X,
  Cpu,
  UserRound,
  Github,
  Layers3,
  Sparkles,
} from 'lucide-react'
import { models, best, loadGame, points, type Round, type Game, type Kind } from './model'
import { Dialog, Picture, Pixels, Lesson } from './Visual'
import { Lab } from './Lab'
import './style.css'

const pages = ['Challenge', 'Photo lab', 'Models']
function Header({ page, go }: { page: number; go: (i: number) => void }) {
  const [help, setHelp] = useState(false)
  return (
    <header>
      <div className="bar">
        <button className="brand" onClick={() => go(0)}>
          <img src="./mark.svg" alt="" />
          Pixelogue
        </button>
        <nav>
          {pages.map((p, i) => (
            <button key={p} aria-current={i === page ? 'page' : undefined} onClick={() => go(i)}>
              {p}
            </button>
          ))}
        </nav>
        <button className="help" onClick={() => setHelp(true)}>
          <CircleHelp size={18} />
          How to play
        </button>
        {help && (
          <Dialog title="How to play" close={() => setHelp(false)}>
            <h2>How to play</h2>
            <ol>
              <li>Pick the label that fits the picture. Your first choice counts.</li>
              <li>
                Compare your answer with the model’s best guess from the same choices. Each correct
                guess scores one point.
              </li>
              <li>
                Explore the pixels and code, or continue. After every two rounds, the choices
                increase from three to five to ten.
              </li>
            </ol>
            <p>
              The challenge alternates between clothing and color photos. Try your own image in
              Photo lab without changing your score.
            </p>
            <button className="primary" onClick={() => setHelp(false)}>
              Got it <Check />
            </button>
          </Dialog>
        )}
      </div>
    </header>
  )
}

function Reveal({
  round: r,
  guess,
  last,
  next,
  review = false,
}: {
  round: Round
  guess: number
  last: boolean
  next: () => void
  review?: boolean
}) {
  const labels = models[r.kind].labels,
    ai = best(r.scores, r.options),
    top = best(r.scores)
  const right = guess === r.truth
  const title = right
    ? ai === guess
      ? 'Both correct.'
      : 'You got it!'
    : ai === r.truth
      ? 'AI takes it.'
      : 'Both missed.'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className="reveal">
      <div className="kicker">Round result</div>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <dl>
        {[
          ['Your guess', guess],
          ['AI guess', ai],
          ['Correct label', r.truth],
        ].map(([label, i]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {labels[+i]}{' '}
              {label !== 'Correct label' &&
                (+i === r.truth ? (
                  <Check aria-label="correct" className="ok" />
                ) : (
                  <X className="miss" aria-label="incorrect" />
                ))}
            </dd>
          </div>
        ))}
      </dl>
      <p>
        {r.clue}{' '}
        {top !== ai
          ? 'With all ten choices, the model picked ' +
            labels[top] +
            '. Its best available choice here was ' +
            labels[ai] +
            '.'
          : ''}
      </p>
      <Lesson item={r} />
      <button className="primary" onClick={next}>
        {review ? 'Back to scores' : last ? 'See final scores' : 'Next round'}
        <ArrowRight />
      </button>
    </div>
  )
}

function Score({ game, answers, index }: { game: Game; answers: number[]; index: number }) {
  const { human, ai } = points(game.rounds, answers)
  return (
    <div className="progress">
      <div className="round">
        <b>
          Round {String(index + 1).padStart(2, '0')} <span>/ 06</span>
        </b>
        <div className="steps" aria-hidden="true">
          {game.rounds.map((_, i) => (
            <i key={i} className={i <= index ? 'on' : ''} />
          ))}
        </div>
      </div>
      <div className="score" aria-label={'You ' + human + ', AI ' + ai}>
        <UserRound size={17} />
        You <b>{human}</b>
        <span>vs</span>
        <b>{ai}</b>AI <Cpu size={17} />
      </div>
    </div>
  )
}

function Summary({
  game,
  answers,
  reset,
  review,
}: {
  game: Game
  answers: number[]
  reset: () => void
  review: (i: number) => void
}) {
  const { human, ai } = points(game.rounds, answers)
  return (
    <section className="summary">
      <div className="kicker">Six rounds complete</div>
      <h1>{human === ai ? 'It’s a tie.' : human > ai ? 'You win!' : 'AI wins.'}</h1>
      <h2>
        You {human} &nbsp; / &nbsp; AI {ai}
      </h2>
      <p>
        Revisit any round to explore its lesson. This score covers six selected examples. See Models
        for full test results.
      </p>
      <div className="review">
        {game.rounds.map((r, i) => (
          <button key={i} onClick={() => review(i)}>
            <Pixels item={r} alt={'Review round ' + (i + 1)} />
            <b>{models[r.kind].labels[r.truth]}</b>
            <small>{answers[i] === r.truth ? 'You got it' : 'You missed'}</small>
          </button>
        ))}
      </div>
      <button className="primary" onClick={reset}>
        <RotateCcw size={18} />
        Play again
      </button>
    </section>
  )
}

function GameView({ game }: { game: Game }) {
  const [answers, setAnswers] = useState<number[]>([])
  const [index, setIndex] = useState(0)
  const [review, setReview] = useState(false)
  const r = game.rounds[index],
    picked = answers[index] !== undefined
  const controls = useRef<HTMLDivElement>(null)
  const prev = useRef(0)
  useEffect(() => {
    if (prev.current !== index) {
      window.scrollTo(0, 0)
      prev.current = index
      controls.current?.querySelector('h1')?.focus({ preventScroll: true })
    }
  }, [index])
  if (index === 6)
    return (
      <Summary
        game={game}
        answers={answers}
        reset={() => {
          setAnswers([])
          setReview(false)
          setIndex(0)
        }}
        review={(i) => {
          setReview(true)
          setIndex(i)
        }}
      />
    )
  const labels = models[r.kind].labels
  return (
    <div className="game">
      {review ? (
        <button className="back" onClick={() => setIndex(6)}>
          <ArrowLeft size={16} />
          Back to scores
        </button>
      ) : (
        <Score game={game} answers={answers} index={index} />
      )}
      <div className="spread" key={index}>
        <Picture item={r} alt={r.clue} />
        <div className="questions" ref={controls}>
          {picked ? (
            <Reveal
              round={r}
              guess={answers[index]}
              last={index === 5}
              review={review}
              next={() => setIndex(review ? 6 : index + 1)}
            />
          ) : (
            <>
              <div className="kicker">
                <span className="spark">
                  <Sparkles size={16} />
                </span>
                Human vs AI
              </div>
              <h1 tabIndex={-1}>
                What do <em>you see?</em>
              </h1>
              <p>Pick a label to reveal the model’s guess.</p>
              <div className={'choices ' + (r.options.length > 3 ? 'compact' : '')}>
                {r.options.map((v, i) => (
                  <button
                    key={v}
                    onClick={() => setAnswers((old) => (old.length === index ? [...old, v] : old))}
                  >
                    <span className="letter">{String.fromCharCode(65 + i)}</span>
                    {labels[v]}
                    <ArrowRight className="arrow" size={19} />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Models({ game }: { game?: Game }) {
  return (
    <section className="models">
      <div className="kicker">
        <Layers3 size={18} />
        Behind the challenge
      </div>
      <h1>
        Meet the <em>models</em>
      </h1>
      <p>
        Burhan Ali Khan trained two convolutional neural networks in PyTorch. Each takes a tiny
        image and predicts one of ten labels. The challenge narrows the options in early rounds.
      </p>
      <div className="pair">
        {(['fashion', 'color'] as Kind[]).map((k, i) => {
          const m = models[k]
          return (
            <article key={k}>
              <h2>{m.name}</h2>
              <p>
                {i
                  ? 'Animals and vehicles · 32 × 32 RGB'
                  : 'Clothing and accessories · 28 × 28 grayscale'}
              </p>
              <div className="film">
                {game?.rounds
                  .filter((r) => r.kind === k)
                  .map((r) => (
                    <Pixels key={r.index} item={r} alt={r.clue} />
                  ))}
              </div>
              {game && (
                <p>
                  <b>{(game.correct[k] / 100).toFixed(2)}% test accuracy</b>
                  <br />
                  {game.correct[k].toLocaleString('en-US')} of 10,000 test images classified
                  correctly with all ten labels in evaluation mode.
                </p>
              )}
              <p>
                {i
                  ? 'The network uses batch normalization. Its forward method runs two blocks, even though the notebook defines three.'
                  : 'Two convolution blocks reduce the image to ten 7 × 7 feature maps before the final classification step.'}
              </p>
              <a href={m.notebook} target="_blank" rel="noreferrer">
                Training notebook <ArrowUpRight size={16} />
              </a>
              <a
                href={
                  i
                    ? 'https://www.cs.toronto.edu/~kriz/cifar.html'
                    : 'https://github.com/zalandoresearch/fashion-mnist'
                }
                target="_blank"
                rel="noreferrer"
              >
                Dataset <ArrowUpRight size={16} />
              </a>
            </article>
          )
        })}
      </div>
    </section>
  )
}

function App() {
  const [page, setPage] = useState(0)
  const [game, setGame] = useState<Game>()
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    loadGame()
      .then(setGame)
      .catch(() => setFailed(true))
  }
  useEffect(load, [])
  function go(n: number) {
    setPage(n)
    window.scrollTo(0, 0)
  }
  return (
    <>
      <Header page={page} go={go} />
      <main>
        <div hidden={page !== 0}>
          {game ? (
            <GameView game={game} />
          ) : failed ? (
            <div role="alert">
              The challenge couldn’t load. <button onClick={load}>Retry</button>
            </div>
          ) : (
            <p role="status">Loading the first round…</p>
          )}
        </div>
        {page === 1 && <Lab />}
        {page === 2 && <Models game={game} />}
      </main>
      <footer>
        <div className="bar">
          <span>
            Trained &amp; built by <b>Burhan Ali Khan</b>
          </span>
          <a href="https://github.com/burhanalikhan" target="_blank" rel="noreferrer">
            <Github size={16} />
            GitHub
            <ArrowUpRight size={15} />
          </a>
        </div>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
