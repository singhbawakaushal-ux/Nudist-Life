import { Link } from 'react-router-dom'

const VALUES = [
  { title: 'Body acceptance', text: 'Feel at ease in your own skin, at home and with others.' },
  { title: 'Clothes-free comfort', text: 'Naturism is a simple, everyday way to live without clothes.' },
  { title: 'Time in nature', text: 'Sun, air, water, and open space are part of the lifestyle.' },
  { title: 'Respect and consent', text: 'A naturist space stays kind, private, and adult.' },
]

export default function LifestyleIntro({ variant = 'stories' }) {
  const gallery = variant === 'gallery'

  return (
    <section className="lifestyle-hero" aria-labelledby="lifestyle-hero-title">
      <p className="lifestyle-kicker">{gallery ? 'Naturist gallery' : 'Naturist lifestyle'}</p>
      <h2 id="lifestyle-hero-title" className="lifestyle-title">
        {gallery ? 'Everyday life, lived unclothed' : 'Live comfortable in your own skin'}
      </h2>
      <p className="lifestyle-copy">
        {gallery
          ? 'These photos and videos show naturist living at home, outdoors, and among friends. Comfort without clothes is ordinary, calm, and human.'
          : 'Naked Stories is a quiet place for naturist reading. These books follow people choosing clothes-free living, body acceptance, and time in nature.'}
      </p>
      <ul className="lifestyle-values">
        {VALUES.map((item) => (
          <li key={item.title}>
            <strong>{item.title}</strong>
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
      <p className="lifestyle-invite">
        <Link to="/lifestyle">{gallery ? 'See why this way of living matters' : 'New here? See why people choose nudism'}</Link>
      </p>
    </section>
  )
}
