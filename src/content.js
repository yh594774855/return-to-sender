export const FLOORS = [
  {
    name: 'Sorting Hall',
    rooms: [
      [['paperling', 330, 230], ['paperling', 695, 382], ['paperling', 310, 500], ['spitter', 770, 222]],
      [['paperling', 250, 180], ['paperling', 730, 190], ['paperling', 260, 500], ['spitter', 770, 470], ['stampede', 500, 170]],
      [['paperling', 240, 200], ['paperling', 750, 450], ['spitter', 770, 180], ['stampede', 300, 470]],
    ],
  },
  {
    name: 'Pneumatic Tubes',
    rooms: [
      [['paperling', 250, 200], ['spitter', 760, 210], ['stampede', 760, 480]],
      [['paperling', 220, 490], ['spitter', 780, 180], ['turret', 500, 120], ['stampede', 300, 220]],
      [['paperling', 220, 200], ['paperling', 750, 480], ['spitter', 770, 200], ['turret', 500, 120]],
    ],
    boss: ['franking', 500, 190, 16],
  },
  {
    name: 'Dead Letter Office',
    rooms: [
      [['paperling', 240, 210], ['clerk', 760, 400], ['spitter', 770, 170]],
      [['splitter', 280, 180], ['clerk', 730, 200], ['splitter', 700, 490], ['turret', 500, 120]],
      [['clerk', 250, 210], ['splitter', 740, 190], ['spitter', 760, 460], ['turret', 500, 120]],
    ],
  },
  {
    name: 'Parcel Depot',
    rooms: [
      [['paperling', 230, 190], ['bomber', 760, 470], ['stampede', 770, 180]],
      [['bomber', 250, 200], ['clerk', 760, 210], ['turret', 500, 120], ['splitter', 730, 480]],
      [['bomber', 250, 200], ['bomber', 750, 460], ['stampede', 750, 200], ['turret', 500, 120]],
    ],
    boss: ['waxKnight', 500, 180, 22],
  },
  {
    name: 'Rooftop in the Storm',
    rooms: [
      [['paperling', 240, 200], ['spitter', 760, 180], ['stampede', 760, 480], ['bomber', 250, 480]],
      [['clerk', 250, 200], ['splitter', 750, 200], ['turret', 500, 120], ['bomber', 740, 480]],
      [['clerk', 250, 200], ['splitter', 740, 200], ['spitter', 760, 460], ['bomber', 260, 480], ['turret', 500, 120]],
    ],
    boss: ['postmaster', 500, 180, 30],
  },
];

export const TUTORIAL_PROMPTS = [
  { event: 'throw', action: 'THROW', instruction: 'Send the glaive downrange.' },
  { event: 'recall', action: 'RECALL', instruction: 'Press again or hold to call it home.' },
  { event: 'recall-hit', action: 'LINE UP THE RETURN', instruction: 'Bring an enemy between you and the glaive.' },
  { event: 'snatch', action: 'DASH-SNATCH', instruction: 'Dash through the lodged glaive.' },
  { event: 'reflect', action: 'RETURN TO SENDER', instruction: 'Recall through an enemy shot.' },
];

export const UPGRADES = {
  extraRicochet: { name: 'Extra Ricochet', description: 'The glaive bounces one more time.', icon: '↗' },
  quickHands: { name: 'Quick Hands', description: 'Throw the glaive faster.', icon: '»' },
  secondWind: { name: 'Second Wind', description: 'Gain one heart and raise your limit.', icon: '♥' },
  pierceShields: { name: 'Ledger Breaker', description: 'The glaive cuts through clerk shields.', icon: '✦' },
  heavyRecall: { name: 'Heavy Recall', description: 'Recall hits harder from any distance.', icon: '◆' },
  magnetCatch: { name: 'Magnet Catch', description: 'Catch the glaive from farther away.', icon: '⌁' },
  splitRecall: { name: 'Split Recall', description: 'Recall cuts a wider path.', icon: 'Ⅱ' },
  inkTrail: { name: 'Ink Trail', description: 'Recall hits harder and leaves an ink-red trail.', icon: '〰' },
  dashEcho: { name: 'Dash Echo', description: 'Your dash hurts enemies you pass through.', icon: '◇' },
  postageDue: { name: 'Postage Due', description: 'Every fifth reflected hit restores a heart.', icon: '✉' },
};

export const FLOOR_UPGRADES = [
  ['extraRicochet', 'quickHands', 'secondWind'],
  ['pierceShields', 'heavyRecall', 'magnetCatch'],
  ['splitRecall', 'inkTrail', 'dashEcho'],
  ['postageDue', 'secondWind', 'extraRicochet'],
];
