"use client";

import { useId } from "react";
import { create } from "qrcode";

export default function FriendQrBoard({ url, label }: { url: string; label: string }) {
  const { modules } = create(url, { errorCorrectionLevel: "Q" });
  const id = useId();
  const size = modules.size;
  const border = 5;
  const end = size - 0.5;
  const corners = [[0, 0], [size - 7, 0], [0, size - 7]];
  const stones = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (corners.some(([left, top]) => x >= left && x < left + 7 && y >= top && y < top + 7)) continue;
      const dark = modules.get(y, x);
      if (modules.isReserved(y, x)) {
        stones.push(<rect key={y * size + x} x={x} y={y} width="1" height="1" fill={dark ? "#1b221e" : "#f2d9a8"} />);
      } else if (dark) {
        stones.push(<rect key={y * size + x} x={x + 0.02} y={y + 0.02} width=".96" height=".96" rx=".38" fill={`url(#${id}-black)`} />);
      } else if ((x * 37 + y * 19 + x * y * 3) % 11 < 5) {
        stones.push(<circle key={y * size + x} cx={x + 0.5} cy={y + 0.5} r=".46" fill={`url(#${id}-white)`} />);
      }
    }
  }
  const lines = Array.from({ length: size }, (_, i) =>
    `M${i + 0.5} .5V${end} M.5 ${i + 0.5}H${end}`).join(" ");

  return (
    <svg aria-label={label} className="friend-qr-board" role="img" viewBox={`-${border} -${border} ${size + 2 * border} ${size + 2 * border}`}>
      <defs>
        <linearGradient id={`${id}-wood`} x2="100%" y2="10%">
          <stop stopColor="#f4ddaf" />
          <stop offset=".58" stopColor="#ebc68c" />
          <stop offset="1" stopColor="#f1d4a0" />
        </linearGradient>
        <radialGradient id={`${id}-black`} cx="31%" cy="24%" r="80%">
          <stop stopColor="#405047" />
          <stop offset=".64" stopColor="#222c26" />
          <stop offset="1" stopColor="#121914" />
        </radialGradient>
        <radialGradient id={`${id}-white`} cx="30%" cy="20%" r="80%">
          <stop stopColor="#fff" />
          <stop offset=".72" stopColor="#f9f7ee" />
          <stop offset="1" stopColor="#d7d0bc" />
        </radialGradient>
      </defs>
      <rect fill={`url(#${id}-wood)`} height={size + 2 * border} rx="1" width={size + 2 * border} x={-border} y={-border} />
      {Array.from({ length: 19 }, (_, i) => {
        const x = -border + 1 + i * (size + 2 * border - 2) / 19;
        return <path key={i} d={`M${x} -4Q${x + 0.85} ${size / 2} ${x + 0.13} ${size + 4}`}
          fill="none" stroke="#ad8050" strokeOpacity=".2" strokeWidth=".05" />;
      })}
      <path d={lines} fill="none" stroke="#967344" strokeOpacity=".68" strokeWidth=".045" />
      {stones}
      {corners.map(([x, y]) => (
        <g key={`${x}.${y}`} transform={`translate(${x} ${y})`}>
          <rect fill="#1b221e" height="7" rx=".45" width="7" />
          <rect fill="#f8f3e7" height="5" rx=".26" width="5" x="1" y="1" />
          <rect fill={`url(#${id}-black)`} height="3" rx=".65" width="3" x="2" y="2" />
        </g>
      ))}
    </svg>
  );
}
