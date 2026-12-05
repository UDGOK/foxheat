import ShareMeta from './ShareMeta';
import Head from 'next/head';
import {SiteNav,SiteFooter} from './SiteNav';
import {catalog,phone,phoneHref} from './catalog';
export function PublicPage({title,description,children,exactTitle=false}){
  return <div className="paper wind-site"><Head><title>{exactTitle?title:title+' | Fox Heat & Air'}</title><meta name="description" content={description}/><meta name="viewport" content="width=device-width,initial-scale=1"/><link rel="icon" href="/icon.png"/><link rel="stylesheet" href="/field.css"/><link rel="stylesheet" href="/wind-site.css"/></Head><ShareMeta title={exactTitle?title:title+' | Fox Heat & Air'} description={description}/><SiteNav/><main id="main-content" tabIndex={-1}>{children}</main><SiteFooter/></div>;
}
export function Directory(){return <div className="directory">{catalog.map(c=><a key={c.id} href={'/services/'+c.id}><img src={'/scenes/'+(c.id==='duct-cleaning'?'cooling':c.image)+'.webp'} loading="lazy" alt=""/><span>{c.title}</span><b aria-hidden="true">↗</b></a>)}</div>;}
export function Call(){return <a className="field-call" href={phoneHref}>Call {phone} ↗</a>;}

