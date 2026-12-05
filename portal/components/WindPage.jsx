import Atmosphere from './Atmosphere';
export function WindHero({theme,kicker,title,description,children,headingId}){
  return <div className={'wind-hero tone-'+theme}>
    <div className="wind-copy"><div className="wind-place">{kicker}</div><h1 id={headingId}>{title}</h1>{description&&<p>{description}</p>}<div className="wind-actions">{children}</div></div>
    <Atmosphere theme={theme}/>
  </div>;
}
