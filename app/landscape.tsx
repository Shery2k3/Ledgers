// Decorative artwork stays in the app bundle for offline use.
export function Landscape() {
  return (
    <svg
      viewBox="0 0 640 270"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sky" cx="79%" cy="47%" r="64%">
          <stop stopColor="#a0f3d8" />
          <stop offset=".32" stopColor="#4fada2" />
          <stop offset=".7" stopColor="#256276" />
          <stop offset="1" stopColor="#153444" />
        </radialGradient>
        <linearGradient id="shade" x2=".87" y2=".15">
          <stop stopColor="#112d36" />
          <stop offset=".38" stopColor="#112d36" stopOpacity=".96" />
          <stop offset="1" stopColor="#112d36" stopOpacity="0" />
        </linearGradient>
        <path
          id="fir"
          d="M0 0 -3 10 -1 9 -5 17 -2 16 -7 25 -3 23 -9 33 9 33 3 23 7 25 2 16 5 17 1 9 3 10Z"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0H640V270H0Z" />
      {Array.from({ length: 55 }, (_, i) => (
        <circle
          key={i}
          fill="#fff"
          opacity={0.35 + (i % 5) * 0.11}
          cx={280 + ((i * 137) % 360)}
          cy={7 + ((i * i * 37) % 97)}
          r={i % 4 === 0 ? 1 : 0.55}
        />
      ))}
      <circle cx="512" cy="77" r="43" fill="#dcffe8" opacity=".12" />
      <circle cx="512" cy="77" r="32" fill="#edffdc" />
      <path
        fill="#61b9ae"
        d="M180 150 326 77 369 107 406 94 461 118 482 105 515 112 575 79 640 108V270H180Z"
      />
      <path
        fill="#398a8c"
        d="M148 145 319 90 354 107 407 69 428 86 435 85 478 121 495 129 584 91 640 97V270H148Z"
      />
      <path
        fill="#93daca"
        d="m365 99 42-30 21 17 7-1 22 19-26-14 4 7-28-18-14 19 4-13Z"
      />
      <path
        fill="#236678"
        d="M100 181 305 103 330 110 360 96 431 138 456 134 490 149 545 129 590 114 640 84V270H100Z"
      />
      <path
        fill="#1a4c60"
        d="M0 180 260 112 305 119 415 161 456 166 519 147 603 126 640 118V270H0Z"
      />
      <path fill="#123747" d="M0 103 Q330 111 477 189L640 139V270H0Z" />
      <g fill="#0c2835">
        {Array.from({ length: 60 }, (_, i) => {
          const x = 355 + i * 5,
            y = 222 - (x - 355) * 0.21 - 18 * Math.sin(i / 9 + 2),
            s = 0.4 + ((i * 17) % 23) / 30 + (i > 45 ? 0.75 : 0);
          return (
            <use
              key={i}
              href="#fir"
              transform={`translate(${x} ${y - s * 30}) scale(${s})`}
            />
          );
        })}
        <path d="M310 230Q440 213 520 187T640 145V270H310Z" />
      </g>
      <path fill="url(#shade)" d="M0 0H640V270H0Z" />
    </svg>
  );
}
