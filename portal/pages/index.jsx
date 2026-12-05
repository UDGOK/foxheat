import Head from 'next/head';
import { useState } from 'react';
import Airflow from '../components/Airflow';

export default function Home() {
  const [heating, setHeating] = useState(false);
  const [entered, setEntered] = useState(false);
  const mode = heating ? 'Heating' : 'Cooling';

  return <div className={[heating && 'warm', entered && 'entered'].filter(Boolean).join(' ')}
    onTouchMove={() => setEntered(true)} onWheel={() => setEntered(true)}>
    <Head>
      <title>Fox Heat &amp; Air | Follow the Air</title>
      <meta name="theme-color" content="#141b19" />
      <link rel="icon" href="/icon.png" />
      <link rel="stylesheet" href="/comfort.css" />
    </Head>
    <header>
      <a className="brand" href="/"><img src="/fox-mark.webp" alt="" /><b>FOX</b> HEAT &amp; AIR</a>
      <nav><a href="/desk.html?service=maintenance">Building maintenance</a><a href="/desk.html">Client login ↗</a></nav>
    </header>
    <main>
      <div className="room" />
      <Airflow heating={heating} />
      <section>
        <div className="eyebrow">FOX HEAT &amp; AIR</div>
        <h1>Follow<br />the <i>air.</i></h1>
        <p>Heating, cooling &amp; building maintenance.</p>
        <a className="book" href={'/desk.html?service=' + mode.toLowerCase()}>Schedule service <span>↗</span></a>
      </section>
      <aside aria-label="Comfort dial">
        <div className="dial">
          <strong>{heating ? '74°' : '72°'}</strong><small>{mode.toUpperCase()}</small>
          <input aria-label="Comfort dial" type="range" min="0" max="1" step="1"
            value={Number(heating)} aria-valuetext={mode} onChange={event => setHeating(event.target.value === '1')} />
        </div>
        <div className="modes">
          {['Cooling', 'Heating'].map(label => <button key={label} aria-pressed={mode === label}
            onClick={() => setHeating(label === 'Heating')}>{label}</button>)}
        </div>
      </aside>
    </main>
  </div>;
}
