// Everyday scenes for the goods previews: the character shown where it would actually live.
// Flat illustrations in SVG (no API cost). `img` is the full character image, `cut` the same
// character with its background removed, `friend` another character for the trading scene.

type P = { img: string; cut: string; name: string; friend: string; uid: string };

const short = (s: string, n = 7) => (s.length > n ? s.slice(0, n) + "…" : s);

function Wood({ id, from, to }: { id: string; from: string; to: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor={from} />
      <stop offset="1" stopColor={to} />
    </linearGradient>
  );
}

const grain = (y0: number, y1: number, color = "rgba(90,50,20,.14)") =>
  Array.from({ length: 6 }, (_, i) => {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / 6;
    return <path key={i} d={`M0 ${y} C 60 ${y - 3}, 120 ${y + 4}, 200 ${y - 1}`} stroke={color} strokeWidth="1" fill="none" />;
  });

// Sticker on a laptop lid
function StickerScene({ img, uid }: P) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <Wood id={`w${uid}`} from="#e6cfae" to="#cfae86" />
        <linearGradient id={`lid${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b6168" />
          <stop offset="1" stopColor="#3b4046" />
        </linearGradient>
        <clipPath id={`st${uid}`}><circle cx="0" cy="0" r="31" /></clipPath>
        <filter id={`sh${uid}`} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity=".3" /></filter>
      </defs>
      <rect width="200" height="200" fill={`url(#w${uid})`} />
      {grain(0, 200)}
      <g transform="rotate(-7 100 95)">
        <rect x="14" y="22" width="172" height="124" rx="12" fill={`url(#lid${uid})`} filter={`url(#sh${uid})`} />
        <rect x="14" y="22" width="172" height="124" rx="12" fill="none" stroke="rgba(255,255,255,.12)" />
        {/* other stickers, for a lived-in laptop */}
        <circle cx="44" cy="52" r="13" fill="#f9d648" />
        <path d="M44 44 l2.5 5 5.5 .8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z" fill="#e97d32" />
        <rect x="132" y="104" width="38" height="22" rx="11" fill="#99c341" transform="rotate(10 151 115)" />
        <rect x="30" y="108" width="30" height="20" rx="4" fill="#fff" opacity=".85" transform="rotate(-12 45 118)" />
        <g transform="translate(108 80) rotate(9)" filter={`url(#sh${uid})`}>
          <circle r="36" fill="#fff" />
          <image href={img} x="-31" y="-31" width="62" height="62" preserveAspectRatio="xMidYMid slice" clipPath={`url(#st${uid})`} />
        </g>
      </g>
      {/* coffee cup peeking in */}
      <circle cx="186" cy="186" r="30" fill="#f4efe7" />
      <circle cx="186" cy="186" r="22" fill="#6b4329" />
      <ellipse cx="179" cy="180" rx="7" ry="3" fill="rgba(255,255,255,.25)" />
    </svg>
  );
}

// Acrylic stand on a desk, by a plant and a mug
function AcrylicScene({ cut, uid }: P) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={`wall${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf6ee" />
          <stop offset="1" stopColor="#efe5d6" />
        </linearGradient>
        <Wood id={`d${uid}`} from="#c99160" to="#a8703f" />
        <filter id={`acr${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="3.5" result="edge" />
          <feFlood floodColor="#ffffff" floodOpacity=".92" />
          <feComposite in2="edge" operator="in" result="rim" />
          <feMerge><feMergeNode in="rim" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id={`soft${uid}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <rect width="200" height="128" fill={`url(#wall${uid})`} />
      {/* window light */}
      <path d="M128 0 L200 0 L200 96 L160 128 L96 128 Z" fill="#fff" opacity=".45" />
      <rect y="124" width="200" height="76" fill={`url(#d${uid})`} />
      {grain(132, 200, "rgba(60,30,10,.16)")}
      <rect y="124" width="200" height="3" fill="rgba(0,0,0,.08)" />
      {/* plant */}
      <ellipse cx="34" cy="134" rx="18" ry="3" fill="rgba(0,0,0,.18)" filter={`url(#soft${uid})`} />
      <path d="M20 108 h28 l-4 26 h-20z" fill="#e7dccb" />
      <path d="M34 108 C 20 90, 14 80, 18 66 C 30 74, 34 90, 34 108" fill="#6fa53a" />
      <path d="M34 108 C 46 88, 54 82, 56 68 C 42 74, 36 90, 34 108" fill="#88bd4b" />
      <path d="M34 108 C 30 86, 34 70, 40 58 C 44 74, 40 92, 34 108" fill="#5c9431" />
      {/* mug */}
      <ellipse cx="168" cy="138" rx="17" ry="3" fill="rgba(0,0,0,.18)" filter={`url(#soft${uid})`} />
      <rect x="154" y="110" width="26" height="28" rx="4" fill="#f9d648" />
      <path d="M180 116 c9 0 9 14 0 14" stroke="#f9d648" strokeWidth="4" fill="none" />
      <ellipse cx="167" cy="110" rx="13" ry="2.6" fill="#6b4329" />
      {/* the stand */}
      <ellipse cx="100" cy="164" rx="40" ry="6" fill="rgba(0,0,0,.22)" filter={`url(#soft${uid})`} />
      <image href={cut} x="60" y="58" width="80" height="98" preserveAspectRatio="xMidYMax meet" filter={`url(#acr${uid})`} />
      <ellipse cx="100" cy="158" rx="34" ry="7" fill="rgba(255,255,255,.55)" stroke="rgba(255,255,255,.95)" strokeWidth="1.2" />
      <path d="M70 157 a30 5 0 0 0 26 4" stroke="#fff" strokeWidth="1.4" fill="none" opacity=".9" />
    </svg>
  );
}

// Plush sitting on a bed, between pillow and blanket
function PlushScene({ cut, name, uid }: P) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={`sheet${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef2f7" />
          <stop offset="1" stopColor="#dfe6ef" />
        </linearGradient>
        <pattern id={`blank${uid}`} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <rect width="16" height="16" fill="#fbe2cf" />
          <rect width="8" height="16" fill="#f4c8a8" />
        </pattern>
        <filter id={`ds${uid}`} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="4" floodOpacity=".22" /></filter>
      </defs>
      <rect width="200" height="200" fill={`url(#sheet${uid})`} />
      <path d="M0 60 C 50 70, 90 52, 200 66" stroke="#cfd8e3" strokeWidth="2" fill="none" />
      <path d="M0 110 C 60 100, 120 120, 200 104" stroke="#d3dbe6" strokeWidth="2" fill="none" />
      {/* pillow */}
      <rect x="18" y="14" width="164" height="70" rx="30" fill="#ffffff" filter={`url(#ds${uid})`} />
      <path d="M40 50 C 80 40, 120 58, 160 46" stroke="#e7ecf2" strokeWidth="2" fill="none" />
      {/* plush */}
      <image href={cut} x="32" y="30" width="136" height="134" preserveAspectRatio="xMidYMax meet" filter={`url(#ds${uid})`} />
      {/* blanket over the front */}
      <path d="M-10 166 C 50 156, 140 174, 210 160 L210 210 L-10 210 Z" fill={`url(#blank${uid})`} filter={`url(#ds${uid})`} />
      <path d="M-10 166 C 50 156, 140 174, 210 160" stroke="#fff" strokeWidth="3" fill="none" opacity=".7" />
      {/* sewn-on tag */}
      <g transform="translate(138 176) rotate(-6)">
        <rect width="54" height="16" rx="3" fill="#fff" stroke="#d9534f" strokeDasharray="3 2" />
        <text x="27" y="11.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#1f4846">{short(name, 6)}</text>
      </g>
    </svg>
  );
}

// Craft kit on a cutting mat, with scissors, thread and felt
function KitScene({ img, uid }: P) {
  const grid = Array.from({ length: 11 }, (_, i) => i * 20);
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <filter id={`ks${uid}`} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="2" dy="4" stdDeviation="3" floodOpacity=".28" /></filter>
        <clipPath id={`kc${uid}`}><rect x="70" y="58" width="60" height="58" rx="6" /></clipPath>
      </defs>
      <rect width="200" height="200" fill="#4f7f63" />
      {grid.map((v) => <path key={"h" + v} d={`M0 ${v} H200`} stroke="rgba(255,255,255,.14)" />)}
      {grid.map((v) => <path key={"v" + v} d={`M${v} 0 V200`} stroke="rgba(255,255,255,.14)" />)}
      {/* felt pieces */}
      <rect x="12" y="14" width="34" height="34" rx="3" fill="#f3a4b8" transform="rotate(-14 29 31)" />
      <rect x="30" y="34" width="30" height="30" rx="3" fill="#f9d648" transform="rotate(10 45 49)" />
      {/* the kit box */}
      <g filter={`url(#ks${uid})`} transform="rotate(-4 100 100)">
        <rect x="58" y="34" width="84" height="118" rx="7" fill="#f9d648" />
        <text x="100" y="51" textAnchor="middle" fontSize="10" fontWeight="900" fill="#1f4846">いるモン</text>
        <rect x="70" y="58" width="60" height="58" rx="6" fill="#fff" />
        <image href={img} x="70" y="58" width="60" height="58" preserveAspectRatio="xMidYMid slice" clipPath={`url(#kc${uid})`} />
        <text x="100" y="131" textAnchor="middle" fontSize="9" fontWeight="900" fill="#1f4846">手づくりキット</text>
        <text x="100" y="143" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#5d6b40">型紙・布・わた入り</text>
      </g>
      {/* scissors */}
      <g transform="translate(34 150) rotate(-30)">
        <circle cx="-10" cy="0" r="9" fill="none" stroke="#e97d32" strokeWidth="5" />
        <circle cx="10" cy="0" r="9" fill="none" stroke="#e97d32" strokeWidth="5" />
        <path d="M-4 -8 L6 -44 M4 -8 L-6 -44" stroke="#c9ced3" strokeWidth="4" strokeLinecap="round" />
      </g>
      {/* thread spools */}
      {[{ x: 164, y: 40, c: "#2f9aa0" }, { x: 172, y: 78, c: "#e97d32" }, { x: 160, y: 168, c: "#f3a4b8" }].map((t, i) => (
        <g key={i} transform={`translate(${t.x} ${t.y})`} filter={`url(#ks${uid})`}>
          <rect x="-12" y="-14" width="24" height="28" rx="3" fill="#d8b38a" />
          <rect x="-10" y="-10" width="20" height="20" fill={t.c} />
          <path d="M-10 -5 H10 M-10 0 H10 M-10 5 H10" stroke="rgba(255,255,255,.35)" />
        </g>
      ))}
      <path d="M160 182 C 140 190, 120 176, 96 186" stroke="#f3a4b8" strokeWidth="1.4" fill="none" />
    </svg>
  );
}

// Trading cards on a café table: yours and a friend's
function TradeScene({ img, friend, name, uid }: P) {
  const card = (x: number, y: number, r: number, src: string, label: string, no: string, id: string) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`} filter={`url(#tsh${uid})`}>
      <rect x="-30" y="-42" width="60" height="84" rx="5" fill="#275a58" />
      <text x="-24" y="-33" fontSize="6" fontWeight="900" fill="#f9d648">{no}</text>
      <clipPath id={`tc${id}${uid}`}><rect x="-25" y="-29" width="50" height="50" rx="4" /></clipPath>
      <rect x="-25" y="-29" width="50" height="50" rx="4" fill="#fff" />
      <image href={src} x="-25" y="-29" width="50" height="50" preserveAspectRatio="xMidYMid slice" clipPath={`url(#tc${id}${uid})`} />
      <text x="0" y="33" textAnchor="middle" fontSize="7" fontWeight="900" fill="#fff">{label}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <Wood id={`t${uid}`} from="#8f5d3d" to="#6e432a" />
        <filter id={`tsh${uid}`} x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="1" dy="3" stdDeviation="2.5" floodOpacity=".35" /></filter>
      </defs>
      <rect width="200" height="200" fill={`url(#t${uid})`} />
      {grain(0, 200, "rgba(0,0,0,.14)")}
      {/* cup and saucer */}
      <circle cx="170" cy="26" r="26" fill="#f4efe7" filter={`url(#tsh${uid})`} />
      <circle cx="170" cy="26" r="16" fill="#fff" />
      <circle cx="170" cy="26" r="12" fill="#b07a4f" />
      {/* face-down deck */}
      <g transform="translate(30 40) rotate(-14)" filter={`url(#tsh${uid})`}>
        <rect x="-18" y="-25" width="36" height="50" rx="4" fill="#275a58" />
        <rect x="-14" y="-21" width="28" height="42" rx="3" fill="none" stroke="#99c341" strokeWidth="1.5" />
        <circle r="6" fill="#99c341" />
      </g>
      {card(68, 118, -8, img, short(name), "No.001", "a")}
      {card(134, 112, 7, friend, "ともだち", "No.027", "b")}
      {/* swap arrows */}
      <g transform="translate(101 54)">
        <circle r="13" fill="#f9d648" />
        <path d="M-6 -3 H5 l-3 -3 M6 3 H-5 l3 3" stroke="#1f4846" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Scene({ id, ...p }: P & { id: string }) {
  if (id === "sticker") return <StickerScene {...p} />;
  if (id === "acrylic") return <AcrylicScene {...p} />;
  if (id === "plush") return <PlushScene {...p} />;
  if (id === "kit") return <KitScene {...p} />;
  return <TradeScene {...p} />;
}
