import { useId } from 'react';

// Generic fallback, shown only when no real photograph is available.
export function CricketIllustration({ name }: { name: string }) {
  const id = useId();
  const colors = ['#3769a9', '#a74239', '#287d78', '#7752a0', '#b26b26', '#476982'];
  const color = colors[Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length];
  return <svg viewBox="0 0 120 140" role="img" aria-label={`Illustrated cricket fallback for ${name}`} className="cricket-illustration">
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="#344252" /><stop offset="1" stopColor="#151c25" /></linearGradient></defs>
    <rect width="120" height="140" fill={`url(#${id})`} />
    <circle cx="60" cy="52" r="39" fill="#ffffff" opacity=".045" />
    <path d="M14 140 20 111Q24 98 46 93L52 83H69L75 93Q97 98 101 111L108 140Z" fill={color} />
    <path d="M46 94 59 111 74 94 68 87 52 87Z" fill="#1d2732" />
    <path d="M31 105 39 140H45L38 101ZM89 105 81 140H75L82 101Z" fill="#fff" opacity=".22" />
    <path d="M45 55Q45 37 60 35Q77 36 78 55L75 73Q70 87 60 89Q49 84 46 72Z" fill="#9da9b5" />
    <path d="M40 55Q40 30 60 27Q81 29 81 55L76 60Q60 51 43 60Z" fill="#263442" stroke="#8192a3" strokeWidth="2" />
    <path d="M40 54Q60 47 83 55L86 60Q61 55 40 62Z" fill="#46596a" />
    <path d="M46 63 51 78 71 78 77 63M49 69 75 69M52 75 72 75" fill="none" stroke="#465565" strokeWidth="2" />
  </svg>;
}
