import Head from 'next/head';
import {useRouter} from 'next/router';

const origin='https://www.okheatair.com';
export default function ShareMeta({title,description}){
  const {asPath}=useRouter();
  const path=asPath.split(/[?#]/)[0],alt='The copper and mint Fox Heat & Air fox winks above the Glenpool, Oklahoma wordmark.';
  return <Head><link rel="canonical" href={origin+path}/>
    <meta property="og:type" content="website"/><meta property="og:site_name" content="Fox Heat & Air"/>
    <meta property="og:title" content={title}/><meta property="og:description" content={description}/>
    <meta property="og:url" content={origin+path}/>
    <meta property="og:image" content={origin+'/fox-social-wink.gif'} key="og-animated"/>
    <meta property="og:image:type" content="image/gif" key="og-animated-type"/>
    <meta property="og:image:width" content="1200" key="og-animated-width"/><meta property="og:image:height" content="630" key="og-animated-height"/>
    <meta property="og:image:alt" content={alt} key="og-animated-alt"/>
    <meta property="og:image" content={origin+'/fox-social.jpg'} key="og-still"/>
    <meta property="og:image:type" content="image/jpeg" key="og-still-type"/><meta property="og:image:alt" content="Fox Heat & Air, Glenpool, Oklahoma" key="og-still-alt"/>
    <meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content={title}/>
    <meta name="twitter:description" content={description}/><meta name="twitter:image" content={origin+'/fox-social-wink.gif'}/><meta name="twitter:image:alt" content={alt}/>
  </Head>;
}
