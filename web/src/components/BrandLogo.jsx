import { useState } from 'react'

export default function BrandLogo({ className = 'w-7 h-7' }) {
  const [imgFailed, setImgFailed] = useState(false)

  if (!imgFailed) {
    return (
      <img
        src="/logo.png"
        alt="BreakBench logo"
        onError={() => setImgFailed(true)}
        className={`${className} rounded-md object-contain shrink-0`}
      />
    )
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-label="BreakBench logo"
      className={`${className} shrink-0`}
    >
      <rect width="64" height="64" rx="14" fill="#18181b" />
      <path
        d="M18 14h17c7.2 0 12 4.1 12 10.2 0 3.7-1.9 6.7-5 8.2L30 29l12-4.8c0 0-3-3.7-7.2-3.7H25v9.8l-7 3.2V14Z"
        fill="#EA580C"
      />
      <path
        d="M18 37.5L25 34.3V43.5h11.2c4.4 0 7.3-2.1 7.3-5.4 0-2.6-1.7-4.5-4.5-5.2l-10.5 3.6 14.3-8.1c4.9 1.6 7.7 5.2 7.7 10 0 6.8-5.3 11.6-13.5 11.6H18V37.5Z"
        fill="#fafafa"
      />
      <path d="M15 33.8L48 21.5l1.6 3.7L16.6 37.5 15 33.8Z" fill="#10b981" />
    </svg>
  )
}
