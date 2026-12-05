import {Html,Head,Main,NextScript} from 'next/document';

export default function Document(){
  return <Html lang="en-US"><Head>{process.env.VERCEL_GIT_COMMIT_SHA&&<meta name="fox-release" content={process.env.VERCEL_GIT_COMMIT_SHA}/>}</Head><body><Main/><NextScript/></body></Html>;
}
