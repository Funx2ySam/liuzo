export function EmptySeatIllustration() {
  return (
    <svg viewBox="0 0 390 480" width="390" height="480" aria-hidden="true" className="seat-illustration">
      <defs>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE2B0" stopOpacity=".42"></stop>
          <stop offset="1" stopColor="#FFD08A" stopOpacity=".05"></stop>
        </linearGradient>
        <radialGradient id="pool">
          <stop offset="0" stopColor="#FFD79E" stopOpacity=".5"></stop>
          <stop offset="1" stopColor="#FFD79E" stopOpacity="0"></stop>
        </radialGradient>
        <linearGradient id="plush" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C9604A"></stop>
          <stop offset="1" stopColor="#5E1F1C"></stop>
        </linearGradient>
      </defs>
      <path d="M172 0h46l100 408H72z" fill="url(#beam)"></path>
      <ellipse cx="195" cy="412" rx="146" ry="30" fill="url(#pool)"></ellipse>
      <path d="M160 414v-12h8v12zM222 414v-12h8v12z" fill="#1A1414"></path>
      <rect x="156" y="300" width="78" height="82" rx="16" fill="url(#plush)"></rect>
      <rect x="150" y="368" width="90" height="28" rx="11" fill="#A8463A"></rect>
      <rect x="138" y="350" width="16" height="54" rx="8" fill="#2A1D1B"></rect>
      <rect x="236" y="350" width="16" height="54" rx="8" fill="#2A1D1B"></rect>
      <path
        d="M168 312h54"
        stroke="#F0A48C"
        strokeOpacity=".6"
        strokeWidth="2"
        strokeLinecap="round"
      ></path>
    </svg>
  )
}
export function ProjectorStage() {
  return (
    <svg className="lz-projector" viewBox="0 0 1080 560" width="1080" height="560" aria-hidden="true">
      <defs>
        <linearGradient id="throw" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFE6BC" stopOpacity=".78"></stop>
          <stop offset=".4" stopColor="#FFD9A0" stopOpacity=".26"></stop>
          <stop offset="1" stopColor="#FFD08A" stopOpacity=".1"></stop>
        </linearGradient>
        <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A3434"></stop>
          <stop offset="1" stopColor="#17161A"></stop>
        </linearGradient>
        <radialGradient id="lamp">
          <stop offset="0" stopColor="#FFF1D6" stopOpacity=".95"></stop>
          <stop offset="1" stopColor="#FFC988" stopOpacity="0"></stop>
        </radialGradient>
      </defs>
      <path d="M312 262L640 20V540L312 288z" fill="url(#throw)"></path>
      <g fill="#FFE9C8" fillOpacity=".7">
        <circle cx="372" cy="262" r="1.6"></circle>
        <circle cx="405" cy="300" r="1.2"></circle>
        <circle cx="440" cy="232" r="1.8"></circle>
        <circle cx="468" cy="318" r="1.4"></circle>
        <circle cx="505" cy="196" r="1.5"></circle>
        <circle cx="520" cy="276" r="2"></circle>
        <circle cx="548" cy="372" r="1.3"></circle>
        <circle cx="572" cy="158" r="1.7"></circle>
        <circle cx="590" cy="300" r="1.4"></circle>
        <circle cx="604" cy="420" r="1.8"></circle>
        <circle cx="612" cy="226" r="1.3"></circle>
      </g>
      <path
        d="M150 334L96 520M206 334l54 186M178 334v186"
        stroke="#2C2829"
        strokeWidth="9"
        strokeLinecap="round"
      ></path>
      <g className="lz-reel" style={{ transformOrigin: '112px 152px' }}>
        <circle cx="112" cy="152" r="66" fill="#1D1C1F" stroke="#5A4A3C" strokeWidth="2"></circle>
        <circle cx="112.0" cy="113.7" r="15.2" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="148.4" cy="140.2" r="15.2" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="134.5" cy="183.0" r="15.2" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="89.5" cy="183.0" r="15.2" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="75.6" cy="140.2" r="15.2" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="112" cy="152" r="9.2" fill="#D9A566"></circle>
      </g>
      <g className="lz-reel" style={{ transformOrigin: '238px 164px' }}>
        <circle cx="238" cy="164" r="52" fill="#1D1C1F" stroke="#5A4A3C" strokeWidth="2"></circle>
        <circle cx="238.0" cy="133.8" r="12.0" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="266.7" cy="154.7" r="12.0" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="255.7" cy="188.4" r="12.0" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="220.3" cy="188.4" r="12.0" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="209.3" cy="154.7" r="12.0" fill="#0B0C0E" stroke="#3C332C"></circle>
        <circle cx="238" cy="164" r="7.3" fill="#D9A566"></circle>
      </g>
      <rect x="72" y="212" width="204" height="126" rx="18" fill="url(#metal)"></rect>
      <path
        d="M90 213h168"
        stroke="#FFE1B8"
        strokeOpacity=".35"
        strokeWidth="1.5"
        strokeLinecap="round"
      ></path>
      <path
        d="M98 292h52M98 304h52M98 316h52"
        stroke="#0B0C0E"
        strokeWidth="4"
        strokeLinecap="round"
      ></path>
      <circle cx="104" cy="246" r="5" fill="#F2C48C"></circle>
      <rect x="274" y="246" width="38" height="58" rx="7" fill="#2A2526"></rect>
      <circle cx="314" cy="275" r="46" fill="url(#lamp)"></circle>
    </svg>
  )
}
