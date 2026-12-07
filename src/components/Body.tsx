import { useId } from 'react'

import { DETAIL, bodyPath } from './bodyPath'

export default function Body({
  variant = 'glow',
  color = '#c9e58f',
  highlight,
  className,
}: {
  variant?: 'glow' | 'mesh'
  color?: string
  highlight?: { x: number; y: number; r?: number }[]
  className?: string
}) {
  const id = useId().replace(/:/g, '')
  const mesh = variant === 'mesh'
  return (
    <svg viewBox="0 -2 200 446" className={className} aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={`${id}fill`} cx="50%" cy="30%" r="70%">
          <stop offset="0" stopColor={mesh ? '#f4f4f6' : color} stopOpacity={mesh ? 0.95 : 0.42} />
          <stop offset="0.55" stopColor={mesh ? '#cfd2d8' : color} stopOpacity={mesh ? 0.75 : 0.16} />
          <stop offset="1" stopColor={mesh ? '#8d9098' : color} stopOpacity={mesh ? 0.35 : 0.05} />
        </radialGradient>
        <linearGradient id={`${id}rim`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
        </linearGradient>
        <pattern id={`${id}grid`} width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M 5 0 L 0 0 0 5" fill="none" stroke={mesh ? '#6b6e76' : color} strokeWidth="0.35" opacity={mesh ? 0.55 : 0.35} />
        </pattern>
        <radialGradient id={`${id}floor`}>
          <stop offset="0" stopColor={mesh ? '#fff' : color} stopOpacity="0.35" />
          <stop offset="1" stopColor={mesh ? '#fff' : color} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}spot`}>
          <stop offset="0" stopColor={color} stopOpacity="0.9" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}clip`}>
          <path d={bodyPath} />
          <ellipse cx="100" cy="37" rx="17" ry="22" />
        </clipPath>
      </defs>
      <ellipse cx="100" cy="434" rx="70" ry="10" fill={`url(#${id}floor)`} />
      <g>
        <path d={bodyPath} fill={`url(#${id}fill)`} />
        <ellipse cx="100" cy="37" rx="17" ry="22" fill={`url(#${id}fill)`} />
        <rect x="0" y="0" width="200" height="440" fill={`url(#${id}grid)`} clipPath={`url(#${id}clip)`} />
        <rect x="0" y="0" width="200" height="440" fill={`url(#${id}rim)`} opacity="0.25" clipPath={`url(#${id}clip)`} />
        {DETAIL.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={mesh ? '#5a5d64' : color} strokeOpacity={mesh ? 0.5 : 0.4} strokeWidth="0.8" strokeLinecap="round" />
        ))}
        <path d={bodyPath} fill="none" stroke={mesh ? '#fff' : color} strokeOpacity={mesh ? 0.5 : 0.55} strokeWidth="0.8" />
        <ellipse cx="100" cy="37" rx="17" ry="22" fill="none" stroke={mesh ? '#fff' : color} strokeOpacity={mesh ? 0.5 : 0.55} strokeWidth="0.8" />
        {highlight?.map((h, i) => (
          <circle key={i} cx={h.x} cy={h.y} r={h.r ?? 18} fill={`url(#${id}spot)`} opacity="0.55" style={{ mixBlendMode: 'screen' }} />
        ))}
      </g>
    </svg>
  )
}
