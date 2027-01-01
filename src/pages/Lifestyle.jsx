import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHomeSteps, toggleHomeStep } from '../lib/storage'

const REASONS = [
  {
    title: 'Your body is already finished',
    text: 'Nudism starts with a simple idea: you do not need clothes to be acceptable. The body you have, as it is today, is enough to sit, swim, cook, and be with people.',
  },
  {
    title: 'Comfort is the point',
    text: 'Air on skin, no waistband, no costume for the house. Most people who try it are surprised by how ordinary it feels after the first few minutes.',
  },
  {
    title: 'Clothes stop ranking people',
    text: 'A suit, a label, a gym body, a careful outfit — they all fall away together. In a naturist space, people meet as they are. Status has nowhere to hang.',
  },
  {
    title: 'Home is the easiest place to begin',
    text: 'You do not need a resort or a crowd. Close your own door, keep a robe nearby, and spend an afternoon the way you already live, only without getting dressed for it.',
  },
  {
    title: 'Sun, water, and open air',
    text: 'Swimming, gardening, and sitting outside are what the lifestyle is built for. Nature does not ask you to cover up before you are allowed to enjoy it.',
  },
  {
    title: 'It stays kind',
    text: 'This is non-sexual nudity among adults. Looking is calm, touching is only with a clear yes, and anyone can dress or leave. Respect is the whole dress code.',
  },
]

const STEPS = [
  'Choose a private hour at home. Lock the door you need to lock, and put a robe where you can reach it.',
  'Take clothes off and do something ordinary: tea, a chapter, music, watering the plants. Give the nervousness ten quiet minutes.',
  'Stay while it feels easy. There is no distance to cover and no one to impress.',
  'When you want company, invite only adults who already agree. Say what the afternoon is, and let anyone keep a wrap.',
  'Come back to it. A lifestyle grows from ordinary days, not from one brave afternoon.',
]

export default function Lifestyle() {
  const [doneSteps, setDoneSteps] = useState(() => getHomeSteps())
  const doneCount = doneSteps.length

  return (
    <main className="page lifestyle-page">
      <section className="lifestyle-hero" aria-labelledby="lifestyle-page-title">
        <p className="lifestyle-kicker">Why nudism</p>
        <h1 id="lifestyle-page-title" className="lifestyle-title">Clothes are optional. You are not.</h1>
        <p className="lifestyle-copy">
          Nudism, or naturism, is the choice to live without clothes when you safely can: at home, in nature, and with other adults who have agreed. It is not a performance. It is comfort, honesty, and the relief of stopping the hiding.
        </p>
        <div className="lifestyle-actions">
          <Link className="lifestyle-action" to="/">Read a story</Link>
          <Link className="lifestyle-action lifestyle-action--quiet" to="/photos">See everyday naturist life</Link>
        </div>
      </section>

      <section className="lifestyle-block" aria-labelledby="lifestyle-reasons-title">
        <h2 id="lifestyle-reasons-title">Why people take them off</h2>
        <ul className="lifestyle-reasons">
          {REASONS.map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="lifestyle-block" aria-labelledby="lifestyle-start-title">
        <h2 id="lifestyle-start-title">Try it this week</h2>
        <p className="lifestyle-copy">
          You can begin alone, in your own rooms. Nobody else has to know until you want them to. Tick a step when you have done it.
        </p>
        <p className="lifestyle-step-count" aria-live="polite">
          {doneCount === STEPS.length ? 'You have tried the week.' : `${doneCount} of ${STEPS.length}`}
        </p>
        <ol className="lifestyle-steps">
          {STEPS.map((step, index) => {
            const done = doneSteps.includes(index)
            return (
              <li key={step} className={done ? 'is-done' : ''}>
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() => setDoneSteps(toggleHomeStep(index))}
                >
                  <span>{step}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      <section className="lifestyle-block lifestyle-close" aria-labelledby="lifestyle-close-title">
        <h2 id="lifestyle-close-title">Then stay with it</h2>
        <p>
          The stories here follow people who chose this life. The gallery shows it as something calm and human: home, friends, sun, and water. Start with a chapter, or with an hour of your own.
        </p>
        <div className="lifestyle-actions">
          <Link className="lifestyle-action" to="/">Open the stories</Link>
          <Link className="lifestyle-action lifestyle-action--quiet" to="/photos">Open the gallery</Link>
        </div>
      </section>
    </main>
  )
}
