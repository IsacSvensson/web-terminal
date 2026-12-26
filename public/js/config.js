/* Alla värden som är tänkta att justeras. Tider i sekunder, avstånd i meter. */
export const CONFIG = {
  version: '2.4.1',
  laneX: [-2.4, 0, 2.4],               // banans tre filer: Vänster, Mitten, Höger
  viewDistance: 105,                   // så långt fram ställs hindren ut
  points: 10,

  // Tidsrundan: jämnt tempo. gap = sekunder mellan hindren
  tempo: { lugnt: { speed: 9, gap: 3.0 }, lagom: { speed: 12, gap: 2.3 }, snabbt: { speed: 15, gap: 1.8 } },

  // Fjälltoppen: svårare för varje nivå. Värdena räknas från nivå 1 och stannar vid sin gräns.
  climb: {
    levelTime: 30, hearts: 3, heartEvery: 10,     // tio klarade i rad ger ett hjärta tillbaka
    speed: { start: 8, step: 0.9, limit: 16 },
    gap: { start: 3.3, step: -0.22, limit: 1.45 },  // aldrig tätare, så att man hinner landa
    cue: { start: 2.4, step: -0.13, limit: 1.2 },   // så länge i förväg visas signalen
    twoLanes: { start: 0.1, step: 0.12, limit: 0.85 }, // andel blockader som täcker två filer
    comboFrom: 3, combo: { start: 0, step: 0.1, limit: 0.4 }, comboGap: { start: 1.6, step: -0.06, limit: 1.15 },
  },

  // Miljöerna följer samma regler. themes = himlar som byts varannan nivå i Fjälltoppen, start = himlen i menyn och tidsrundan
  miljo: {
    vinter: { themes: ['dag', 'skymning', 'natt', 'norrsken'], start: 'skymning', dust: ['#ffffff', '#d9ecf8', '#a9cbe4'], ball: 'Jättesnöboll' },
    djungel: { themes: ['djungel', 'solnedgang', 'djungelnatt', 'guldstaden'], start: 'djungel', dust: ['#c9b98d', '#8f8a70', '#6fa545'], ball: 'Jättebumling' },
  },

  // Stjärnor laddar superkraften. De ligger mellan hindren när det finns tid att ta dem.
  stars: { chance: 0.7, moveFrom: 2.2, handFrom: 2.0, handShare: 0.35, points: 2, handPoints: 10, handEnergy: 3, full: 9, handTime: 1.2 },
  // Superkrafter. time = sekunder, hold = så länge ställningen ska hållas
  // knee, foot, wrist = så mycket högre det ena benet (eller handen) ska vara för att räknas som ett steg, i kroppslängder
  // Banan är fri i calm sekunder när kraften är redo, och igen var calmEvery sekund tills den används
  powers: { hold: 0.45, steps: 4, stepWindow: 2.6, knee: 0.045, foot: 0.07, wrist: 0.12, calm: 4.5, calmEvery: 12, flyga: { time: 5 }, snoboll: { time: 5 }, aka: {} },
  // Färdmedel: farten ökar hela tiden tills man kör in i ett hinder. accel = m/s varje sekund, vanligt är 0,03.
  // Hindren kommer tätare, men aldrig tätare än minGap och minCombo sekunder, så att det går att hinna landa.
  ride: { kinds: ['skateboard', 'hoverboard', 'kickbike', 'cykel', 'inlines'], accel: 0.5, maxSpeed: 50, minGap: 1.0, minCombo: 0.85 },
  countIn: 3,                          // nedräkning efter paus, omkalibrering och "Kliv in i bild"

  // Rörelsetolkning. Alla mått är andelar av kroppslängden (axel till ankel).
  pose: {
    limits: { jump: 0.12, duck: 0.15, lane: 0.25 }, // används tills barnet har gjort övningen
    HIP_SHARE: 0.33,      // höfterna måste upp minst så stor del av hoppgränsen (lyfta armar är inget hopp)
    JUMP_END: 0.55, DUCK_END: 0.67, LANE_DEAD: 0.16, // var rörelsen räknas som avslutad, del av gränsen
    GRAVITY: 8.5,         // fallrörelse i kroppslängder/s², för att förutse hoppets höjd
    EARLY_SPEED: 0.8,     // minsta fart uppåt för att känna igen ett hopp i förväg
    REST_AFTER: 1.2, REST_RANGE: 0.035, REST_MAX: 0.25, REST_UP: 0.6, // står barnet stilla så länge på en ny höjd blir den det nya normalläget
    LANE_MAX: 0.20,       // filgränsen ligger aldrig längre från mitten än så (andel av bildbredden)
    TORSO_TO_BODY: 2.5,   // kroppslängd ≈ bål × 2,5 när fötterna inte syns
    MIN_VISIBILITY: 0.5, LOST_AFTER: 0.9,
  },
  calibration: { SECONDS: 3, SAMPLE_LAST: 1.0, MAX_WOBBLE: 0.035 },
  // Övningen: gränsen sätts till en andel av vad barnet visar, inom rimliga värden
  practice: { SHARE: 0.55, TIMEOUT: 14, jump: [0.05, 0.14], duck: [0.09, 0.22], lane: [0.12, 0.30] },

  hit: { EARLY: 0.4, LATE: 0.18 },     // tidsmarginal runt hindret, väger upp kamerans fördröjning
  jump: { HEIGHT: 1.55, TIME: 0.78 },
  mediapipe: { bundle: '/vendor/mediapipe/vision_bundle.mjs', loader: '/vendor/mediapipe/vision_wasm_internal.js',
    wasm: '/vendor/mediapipe/vision_wasm_internal.wasm', model: '/vendor/mediapipe/pose_landmarker_lite.task' },
};
