// Декоративные элементы (только оформление, aria-hidden): органические пятна, листики, натюрморт из продуктов.

export function Blob({ className = "", variant = 0 }) {
  const paths = [
    "M421 288c-17 84-96 151-187 146S49 371 33 290 66 112 146 70s219-35 258 37 34 97 17 181Z",
    "M394 116c48 59 47 160-4 226s-153 101-232 68S17 300 28 214 98 51 184 37s162 20 210 79Z",
    "M412 230c3 92-70 182-165 190S54 360 41 268 80 85 168 54s159-8 205 44 36 40 39 132Z",
  ];
  return (
    <svg viewBox="0 0 450 450" className={className} aria-hidden="true">
      <path fill="currentColor" d={paths[variant % paths.length]} />
    </svg>
  );
}

export function Leaf({ className = "" }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path fill="currentColor" d="M5 35C5 16 17 5 36 4c0 19-12 31-31 31Z" />
      <path d="M9 31 27 13" stroke="rgb(255 251 243 / .7)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Sparkle({ className = "" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="currentColor" d="M12 2c.6 4.8 2.7 7.4 8 8-5.3.6-7.4 3.2-8 8-.6-4.8-2.7-7.4-8-8 5.3-.6 7.4-3.2 8-8Z" />
    </svg>
  );
}

// Натюрморт для главной: помидор, морковь, лимон, лепёшка, листья — простые формы в тёплой палитре.
export function ProduceStillLife({ className = "" }) {
  return (
    <svg viewBox="0 0 420 380" className={className} aria-hidden="true">
      {/* корзина-миска */}
      <ellipse cx="210" cy="318" rx="170" ry="26" fill="#48372c" opacity=".12" />
      <path d="M58 220h304c-8 64-70 104-152 104S66 284 58 220Z" fill="#c08a4b" />
      <path d="M58 220h304c-2 14-6 26-12 37H70c-6-11-10-23-12-37Z" fill="#a8743a" />
      <path d="M86 262c30 14 74 22 124 22s94-8 124-22" stroke="#dcb17a" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".7" />
      <rect x="48" y="208" width="324" height="18" rx="9" fill="#d9a466" />

      {/* лепёшка (нон) */}
      <g transform="translate(250 120) rotate(14)">
        <ellipse cx="0" cy="0" rx="78" ry="74" fill="#e0a45e" />
        <ellipse cx="0" cy="0" rx="50" ry="47" fill="#f2c88f" />
        {[[-18,-14],[0,-22],[18,-10],[-22,8],[0,4],[20,14],[-6,24]].map(([x,y],i)=> (
          <circle key={i} cx={x} cy={y} r="3.2" fill="#c47f3c" />
        ))}
      </g>

      {/* морковь */}
      <g transform="translate(108 98) rotate(-28)">
        <path d="M0 0c14 0 22 6 22 16L8 132c-2 8-12 8-14 0L-22 16C-22 6-14 0 0 0Z" fill="#eca45e" />
        <path d="M-12 40h14M-8 70h12M-4 100h8" stroke="#d9873f" strokeWidth="3" strokeLinecap="round" />
        <path d="M-2 2c-10-22-24-30-34-28 6 12 16 22 30 28Z" fill="#7f9a6b" />
        <path d="M2 2c4-24 16-36 26-38-2 14-10 28-24 38Z" fill="#63804f" />
      </g>

      {/* помидор */}
      <g transform="translate(176 176)">
        <circle r="56" fill="#c8623e" />
        <ellipse cx="-18" cy="-20" rx="16" ry="10" fill="#e3a184" opacity=".7" transform="rotate(-30 -18 -20)" />
        <path d="M0-52c-6-6-18-8-28-4 8 2 14 6 18 12-10-2-20 2-26 8 12 0 22 0 30-4 0 10 4 18 6 20 2-8 4-14 2-22 10 4 20 4 28 0-8-6-18-8-26-6 4-4 10-6 18-8-12-4-20-2-22 4Z" fill="#4e6a3d" />
      </g>

      {/* лимон */}
      <g transform="translate(300 196) rotate(-12)">
        <ellipse rx="44" ry="34" fill="#f2bc82" />
        <ellipse rx="44" ry="34" fill="#f8d7b0" opacity=".5" transform="translate(-8 -8) scale(.6)" />
        <path d="M42-4c8 0 10 4 10 4s-2 4-10 4" fill="#eca45e" />
      </g>

      {/* листья */}
      <path d="M232 214c-6-40 18-70 58-80-2 40-24 70-58 80Z" fill="#7f9a6b" />
      <path d="M236 210 282 142" stroke="#e5ecd9" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M120 214c-30-18-40-46-30-74 26 10 40 40 30 74Z" fill="#b2c498" />
    </svg>
  );
}
