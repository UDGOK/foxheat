import Head from 'next/head';
import {phoneHref, phone} from './catalog';
export function SiteNav(){
  return <header className="fox-nav"><a className="fox-skip" href="#main-content">Skip to content</a><a className="fox-name" href="/"><img src="/fox-mark.webp" alt="" width="40" height="40"/><b>FOX</b> HEAT &amp; AIR</a><nav aria-label="Main navigation"><a href="/our-services">Services</a><a href="/about">About</a><a href="/contact">Contact</a><a className="login-link" href="/desk.html">Client login ↗</a></nav></header>;
}
export function SiteFooter(){
  return <><Head><link rel="stylesheet" href="/mobile-dispatch.css"/></Head><a className="fox-urgent-call" href={phoneHref}><span>24/7 emergency HVAC service</span><strong>Call {phone} ↗</strong></a><footer className="fox-footer"><div><strong>Fox Heat &amp; Air</strong><p>Glenpool, Oklahoma</p><a href={phoneHref}>{phone}</a></div><nav aria-label="Footer navigation"><a href="/our-services">Our services</a><a href="/service-areas">Service areas</a><a href="/contact?quote=1">Request a quote</a><a href="/customer-testimonials">Customer stories</a><a href="/contact">Contact Fox</a><a href="/fox-social-wink.gif" download="Fox-Heat-and-Air.gif">Download animated logo ↓</a><a href="/desk.html">Client login ↗</a><a href="/desk.html?entry=owner">Owner / manager login ↗</a></nav></footer></>;
}

