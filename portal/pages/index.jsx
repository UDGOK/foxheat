import Head from 'next/head';
import { useState } from 'react';
import { services } from '../components/services';
import {SiteNav,SiteFooter} from '../components/SiteNav';
import {Directory} from '../components/PublicPage';
import {phoneHref,phone} from '../components/catalog';
import useFlight from '../components/useFlight';
import Airflow from '../components/Airflow';

export default function Home() {
  const [heating, setHeating] = useState(false);
  const [inspecting, setInspecting] = useState('');
  const [playing,setPlaying]=useFlight();
  const mode = heating ? 'Heating' : 'Cooling';

  return <div className={heating ? "warm tour" : "tour"}>
    <Head>
      <title>Fox Heat &amp; Air | Glenpool Heating, Cooling &amp; Maintenance</title>
      <meta name="theme-color" content="#141b19" />
      <link rel="icon" href="/icon.png" />
      <meta name="description" content="Glenpool heating installation, AC repair, duct cleaning and building maintenance. Call Fox Heat & Air at (918) 807-3829."/>
      <link rel="stylesheet" href="/comfort.css" /><link rel="stylesheet" href="/field.css" />
    </Head>
    {playing && <button className="flight-control" onClick={()=>setPlaying(false)}>Pause flight Ⅱ</button>}
    <SiteNav/>
    <main className="opening" id="start">
      <div className="room" />
      <section>
        <div className="eyebrow">GLENPOOL, OKLAHOMA · 30 YEARS OF EXPERIENCE</div>
        <h1>Comfort,<br /> <i>built in.</i></h1>
        <p>Heating, cooling and cleaner air for the homes and buildings of Glenpool.</p>
        <a className="home-phone" href={phoneHref}>{phone} ↗</a>
        <a className="book" href={'/desk.html?service=' + mode.toLowerCase()}>Schedule service <span>↗</span></a>
      </section>
      <span className="scroll-hint">Scroll to open the assembly ↓</span>
      <a className="explore" href="#cooling" onClick={event=>{if(!matchMedia('(prefers-reduced-motion: reduce)').matches){event.preventDefault();setPlaying(true);}}}>Explore services · Fly through ↗</a>
      <div className="bench-controls">
        <label>Separate parts<input className="assembly-slider" type="range" min="0" max="100" defaultValue="58" /></label>
        <label>Rotate assembly<input className="turntable" type="range" min="-120" max="120" defaultValue="0" /></label>
      </div>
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
    <div className="stage"><Airflow heating={heating} inspecting={inspecting} /></div>
    <div className="chapters">
      {services.map(([id,title,description],i) => <article className={'chapter'+(inspecting===id?' inspecting':'')} key={id} id={id}>
        <img className="scene-photo" src={'/scenes/'+id+'.webp'} loading="lazy" decoding="async" alt="" />
        {id==='heating' && <div className="thermal-haze" aria-hidden="true" />}
        <div className="copy"><div className="eyebrow">FOX SERVICE COLLECTION · {String(i+1).padStart(2,'0')} / 06</div>
          <div className="scroll-meter" aria-hidden="true"><i/></div>
          <h2>{title}</h2><p>{description}</p>
          <a className="book" href={'/desk.html?service='+id}>Request service ↗</a>
          <button className="inspect" aria-pressed={inspecting===id} onClick={()=>setInspecting(inspecting===id?'':id)}>{inspecting===id?'Return to scene':'Inspect in 3D'}</button>
          {!playing && <button className="play-from" onClick={()=>setPlaying(true)}>Play guided flight ▸</button>}
          <a className="read-service" href={'/services/'+id}>Service details ↗</a>
          <a className="next" href={i+1<services.length?'#'+services[i+1][0]:'#start'}>{i+1<services.length?'Next · '+services[i+1][1]+' ↓':'Back to the entrance ↑'}</a>
        </div>
      </article>)}
    </div>
    <div className="home-directory"><div className="field-intro"><div className="overline">Residential &amp; commercial</div><h2>Service by system.</h2><p>From heating installation to duct cleaning, find the right team for your next visit.</p></div><Directory/></div>
    <SiteFooter/>
  </div>;
}
