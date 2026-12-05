import Head from 'next/head';
import {useState,useRef,useEffect} from 'react';
import {useRouter} from 'next/router';
import {PublicPage} from '../components/PublicPage';
import Atmosphere from '../components/Atmosphere';
import {phone,phoneHref} from '../components/catalog';

const subjects={'heating':'Heating','cooling':'Cooling','duct-cleaning':'Air quality & duct cleaning','maintenance':'Building maintenance','plumbing':'Plumbing','electrical':'Electrical','inspection':'Inspection','general':'General question'};

export default function Contact(){
  const router=useRouter(), ticket=useRef(''), lastBody=useRef(''), feedback=useRef(null), sending=useRef(false);
  const [topic,setTopic]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reference,setReference]=useState('');
  useEffect(()=>{if(router.isReady)setTopic(subjects[router.query.service]||'');},[router.isReady,router.query.service]);
  const [quote,setQuote]=useState(false);
  useEffect(()=>{if(router.isReady)setQuote(router.query.quote==='1');},[router.isReady,router.query.quote]);
  useEffect(()=>{if(reference)feedback.current?.focus();},[reference]);
  async function submit(event){
    event.preventDefault();if(sending.current)return;
    const fields=Object.fromEntries(new FormData(event.currentTarget)),signature=JSON.stringify(fields);
    if(!ticket.current||signature!==lastBody.current)ticket.current=crypto.randomUUID();
    lastBody.current=signature;sending.current=true;setBusy(true);setError('');
    try{
      const response=await fetch('/api/fox/contact',{method:'POST',headers:{'Content-Type':'application/json','X-Fox-Portal':'service-desk'},body:JSON.stringify({...fields,requestId:ticket.current})});
      const reply=await response.json();
      if(!response.ok||!reply.reference)throw Error(typeof reply.error==='string'?reply.error:'Your message could not be sent. Please try again or call Fox.');
      setReference(reply.reference);
    }catch(err){setError(err instanceof TypeError?'Check your connection and try again. Your message is still here.':err.message);}
    finally{sending.current=false;setBusy(false);}
  }
  return <PublicPage title="Contact Fox" description="Send a message to Fox Heat & Air about heating, cooling, or building maintenance in Glenpool, Oklahoma.">
    <Head><link rel="stylesheet" href="/contact-fox.css"/></Head>
    <div className="fox-contact">
      <div className="contact-intro"><div className="wind-place">Glenpool, Oklahoma</div><h1>Talk to <em>Fox.</em></h1><p>Tell us what’s happening at your home or building. Our dispatch team will follow up with you.</p><p className="contact-urgent">Need urgent service? <a href={phoneHref}>Call {phone}</a></p><a className="contact-jump" href="#send-message">Send a message ↓</a><Atmosphere theme="contact"/></div>
      <section className="contact-card" id="send-message" aria-labelledby="form-title">
      {reference?<div ref={feedback} tabIndex="-1" className="contact-done"><span aria-hidden="true">✓</span><h2 id="form-title">Message received.</h2><p>Fox dispatch has your message. Keep <strong>{reference}</strong> for your records.</p><p>To confirm an urgent visit, call <a href={phoneHref}>{phone}</a>.</p><button type="button" onClick={()=>{ticket.current='';setReference('');setTopic('');}}>Send another message</button></div>:
      <form onSubmit={submit}><h2 id="form-title">{quote?'Request a quote':'Send a message'}</h2><label>Request type<select value={quote?'quote':'message'} name="formType" onChange={e=>setQuote(e.target.value==='quote')}><option value="message">Service inquiry</option><option value="quote">Project quote</option></select></label><div className="contact-fields">
        <label>Your name<input required maxLength="100" name="name" autoComplete="name"/></label>
        <label>Email address<input type="email" required maxLength="254" name="email" autoComplete="email"/></label>
        <label>Phone <small>(optional)</small><input type="tel" name="phone" maxLength="32" autoComplete="tel"/></label>
        <label>How can we help?<select name="topic" required value={topic} onChange={e=>setTopic(e.target.value)}><option value="">Select a service</option>{Object.values(subjects).map(v=><option key={v}>{v}</option>)}</select></label>
        {quote&&<><label className="contact-wide">Project scope<textarea name="scope" required maxLength="1400" placeholder="Describe the repair, replacement, or project."/></label><label>Service address or ZIP<input name="location" required maxLength="220" autoComplete="street-address"/></label><label>Budget range<select name="budget" required><option>Need an estimate</option><option>Under $1,000</option><option>$1,000–$5,000</option><option>$5,000–$15,000</option><option>Over $15,000</option></select></label><label>Preferred visit date<input type="date" name="preferred"/></label><label>{({'Heating':'Furnace or heat pump type','Cooling':'AC model or system type','Building maintenance':'Property type and unit count','Plumbing':'Fixture or plumbing system','Electrical':'Circuit or equipment affected','Inspection':'Equipment to inspect','Air quality & duct cleaning':'Rooms or ducts affected'})[topic]||'Equipment or property details'}<input name="equipment" maxLength="200"/></label></>}
        <label className="contact-wide">{quote?'Additional details':'Message'}<textarea name="message" rows="5" maxLength="3000" required={!quote} placeholder="Which rooms, equipment, or property need attention?"/></label>
      </div><div className="contact-trap" aria-hidden="true"><label>Website<input tabIndex="-1" autoComplete="off" name="website"/></label></div>
      {error&&<p className="form-error" role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy?'Sending…':'Send to Fox ↗'}</button></form>}
      </section>
    </div>
    <section className="contact-existing"><h2>Already a client?</h2><p>See your work orders, scheduled visits, and balance.</p><a href="/desk.html">Open your client portal ↗</a></section>
  </PublicPage>;
}
