import { films } from '../services/fixtures.js'
import { missing } from '../core.js'

// A duotone print with an individual silhouette for each film.
const palettes = [
  '#244854 #edac72',
  '#433453 #d2a3ad',
  '#214441 #d9c992',
  '#805049 #ffcd87',
  '#354060 #d4abd3',
  '#126074 #9ad9c7',
  '#423843 #ef7349',
  '#4b593e #f5ca81',
  '#465675 #ceb39e',
  '#18264f #ffb05a',
]
const shapes = [
  'M75 463H401L360 510H134Z M168 458V421H304V458Z M224 418V361H242V418Z',
  'M40 340H440V362H40Z M60 360H76V520H60Z M390 360H406V520H390Z M201 380H281V430H201Z',
  'M0 470L146 256L325 492L421 322L480 430V555H0Z',
  'M68 522V380L240 278L412 380V522H393V392L240 303L87 392V522Z M229 300H250V520H229Z',
  'M200 510L224 294H256L280 510Z M210 285H270V274H210Z M206 238L240 206L274 238Z',
  'M0 451Q78 375 190 445T480 430V541H0Z M310 419L362 276L400 437Z',
  'M128 510V360Q128 300 240 300T352 360V510H310V465H170V510Z M141 360H339V409H141Z',
  'M210 521L230 335H250L270 521Z M240 335L122 234L176 212Z M240 335L341 217L363 271Z M240 335L358 436L304 458Z M240 335L139 453L117 399Z',
  'M50 450Q240 215 430 450Q330 401 240 450Q150 401 50 450Z M235 434H245V542H235Z',
  'M46 384L211 320L262 160L281 158L275 312L429 355L434 376L273 360L259 445L292 472L220 481L182 479L217 450L211 361Z',
]
export function poster(id: number) {
  const m = films[id - 1] ?? missing()
  const [ink, glow] = palettes[id - 1].split(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 720" width="480" height="720" role="img" aria-label="${m.title}">
 <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${ink}"/><stop offset=".58" stop-color="${glow}"/><stop offset=".82" stop-color="#10151d"/></linearGradient>
 <filter id="grain"><feTurbulence baseFrequency=".69" numOctaves="3" stitchTiles="stitch"/></filter></defs>
 <path fill="url(#sky)" d="M0 0H480V720H0Z"/>
 <circle cx="${142 + id * 17}" cy="316" r="133" fill="#fff3cb" opacity=".65"/>
 <path fill="#131b24" fill-rule="evenodd" d="${shapes[id - 1]}"/>
 <path d="M0 505Q95 472 236 508T480 489V720H0Z" fill="#10151d"/>
 <path filter="url(#grain)" opacity=".22" d="M0 0H480V720H0Z"/>
 <g fill="#fff2d8" text-anchor="middle" font-family="serif"><text x="240" y="57" font-size="13" letter-spacing="5">LIUZO  /  N° ${String(id).padStart(2, '0')}</text>
 <text x="246" y="618" font-size="57" letter-spacing="12">${m.title}</text>
 <text x="240" y="671" font-size="16" letter-spacing="5">${m.year}  ·  ${m.mediaType === 'tv' ? 'SERIES' : 'FILM'}</text></g></svg>`
}
