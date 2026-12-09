import { useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import st from './VideoDemo.module.css'

// standard YouTube player in privacy mode, plays inline on iPhone
export default function VideoDemo({ ids, name }: { ids: string[]; name: string }) {
  const [i, setI] = useState(0)
  const id = ids[i]
  return (
    <div>
      <div className={st.frame}>
        <iframe
          key={id}
          src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`}
          title={`${name} demo video`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          loading="lazy"
        />
      </div>
      <div className={st.bar}>
        {ids.length > 1 && (
          <button type="button" onClick={() => setI((i + 1) % ids.length)}>
            <RefreshCw size={14} /> Another video ({i + 1} of {ids.length})
          </button>
        )}
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer">
          <ExternalLink size={14} /> YouTube
        </a>
      </div>
    </div>
  )
}
