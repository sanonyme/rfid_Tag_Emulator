/**
 * Tailored clothing for the 20 × 30 character rig. Each top occupies a native
 * 10 × 9 area at (6, 13); the first two rows leave the neck exposed. Inventory
 * icons keep their own silhouettes. These rows use the corresponding item's
 * palette, and the foreground arm is composited over the left shoulder.
 */
export type WornTopFit = {
  /** 'vest' keeps the elf's base sleeves; 'short' leaves bare forearms; 'long' tails full sleeves. */
  sleeve: 'long' | 'short' | 'vest'
  /** 'tucked' ends neatly above the belt (row 20); 'coat' drapes cleanly over the belt (row 21). */
  hem: 'tucked' | 'coat'
  /** Primary fabric palette key for sleeves & collar (defaults to most frequent swatch). */
  fabric?: string
  /** Optional contrast cuff swatch key on long-sleeve garments. */
  cuff?: string
}

export const WORN_TOP_FIT: Readonly<Record<string, WornTopFit>> = {
  'uhf-field-vest': { sleeve: 'vest', hem: 'tucked', fabric: 'v' },
  'nfc-shift-tee': { sleeve: 'short', hem: 'tucked', fabric: 't' },
  'epc-workshop-hoodie': { sleeve: 'long', hem: 'coat', fabric: 'b', cuff: 'd' },
  'handheld-crew-jersey': { sleeve: 'long', hem: 'tucked', fabric: 'b', cuff: 'w' },
  'antenna-technician-parka': { sleeve: 'long', hem: 'coat', fabric: 'g', cuff: 'f' },
  'qa-lab-coat': { sleeve: 'long', hem: 'coat', fabric: 'w', cuff: 'b' },
  'signal-winter-knit': { sleeve: 'long', hem: 'tucked', fabric: 'r', cuff: 'w' },
  'faraday-shielding-jacket': { sleeve: 'long', hem: 'coat', fabric: 'g', cuff: 'c' },
  'golden-inlay-coat': { sleeve: 'long', hem: 'coat', fabric: 'g', cuff: 'f' },
  'hail-king-julien-shirt': { sleeve: 'short', hem: 'tucked', fabric: 'p' },
}

export const WORN_TOPS: Readonly<Record<string, readonly string[]>> = {
  'uhf-field-vest': [
    '.vvv..vvv.',
    'vvvp..pvvv',
    'vpvvzzvvpv',
    'vvwwzzwwvv',
    '.vpvzzpvv.',
    '.vdpzzpdv.',
    '.vppzzppv.',
    '.vwwzzwwv.',
    '.dddzzddd.',
  ],
  'nfc-shift-tee': [
    '.ttt..ttt.',
    'dttd..dttd',
    'dttttttttd',
    '.tttcccct.',
    '.tttcttct.',
    '.tttctcct.',
    '.tttcccct.',
    '.dttttttd.',
    '.dddddddd.',
  ],
  'epc-workshop-hoodie': [
    '.dww..wwd.',
    'dbbw..wbbd',
    'dbbwbbwbbd',
    '.bbbbLbbb.',
    '.bbbLLLLb.',
    '.bbbbLbbb.',
    '.bdppppdb.',
    '.bbddddbb.',
    '.dddddddd.',
  ],
  'handheld-crew-jersey': [
    '.bbb..bbb.',
    'wbbd..dbbw',
    'wbbbbbbbbw',
    '.bbbwwwwb.',
    '.bbbwLLwb.',
    '.bbbwwwwb.',
    '.bbbwbwwb.',
    '.dbbbbbbd.',
    '.dddddddd.',
  ],
  'antenna-technician-parka': [
    '.fff..fff.',
    'fggf..fggf',
    'dggfzfgggd',
    '.gggzYgLg.',
    '.gpgzYLLg.',
    '.gpgzYgLg.',
    '.gpgzYgpg.',
    '.gggzYggg.',
    '.dddzYddd.',
  ],
  'qa-lab-coat': [
    '.www..www.',
    'swwb..bwws',
    'swwwbbwwws',
    '.wwwbYwww.',
    '.wwwbYLLw.',
    '.wpwbYppw.',
    '.wpwbYppw.',
    '.wwwbYwww.',
    '.sssbYsss.',
  ],
  'signal-winter-knit': [
    '.www..www.',
    'drrw..wrrd',
    'drrrrrrrrd',
    '.rwwwwwrr.',
    '.wrwwwrwr.',
    '.rwrwrwrr.',
    '.rrrwrrrr.',
    '.rrwwwrrr.',
    '.dddddddd.',
  ],
  'faraday-shielding-jacket': [
    '.ccc..ccc.',
    'dggc..cggd',
    'dggczzcggd',
    '.gpczzpcg.',
    '.ggczzcgg.',
    '.gcczzccg.',
    '.gpczzpcg.',
    '.ggczzcgg.',
    '.dddccddd.',
  ],
  'golden-inlay-coat': [
    '.fff..fff.',
    'fggf..fggf',
    'dggyYygggd',
    '.gwyYywwg.',
    '.gwyYyYwg.',
    '.gwyYyYwg.',
    '.ggwYwwgg.',
    '.gyyYyyyg.',
    '.dddYYddd.',
  ],
  'hail-king-julien-shirt': [
    '.ppp..ppp.',
    'dppd..dppd',
    'dppppppppd',
    '.ppjjjjjp.',
    '.pppppjpp.',
    '.pppppjpp.',
    '.ppjppjpp.',
    '.pppjjppp.',
    '.dddddddd.',
  ],
}
