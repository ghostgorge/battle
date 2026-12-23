// 像素图标。界面里画成平面图，场景里挤出成立体方块，同一份图两处用。
export const PAL = {
  k: '#33284d', w: '#ffffff', r: '#ff4d6a', R: '#c22f4e', y: '#ffd23f', Y: '#e8a11f', o: '#ff9f2e', O: '#e06f12',
  b: '#38a8ff', B: '#1f6fd6', c: '#8fe9ff', g: '#5ad16b', G: '#2c9c4c', n: '#b5743f', N: '#7a4a28', s: '#e3eaf4', S: '#9aa9bf',
  p: '#ff8fcf', P: '#d94fae', v: '#b39bff', V: '#6b50cf', t: '#ffe9c2', d: '#565672',
};

export const ICONS = {
  heart: ['............', '..kkk..kkk..', '.krrrkkrrrk.', 'krwwrrrrrrrk', 'krwrrrrrrrrk', 'krrrrrrrrrRk', '.krrrrrrrRk.', '..krrrrrRk..', '...krrrRk...', '....krRk....', '.....kk.....', '............'],
  half: ['............', '..kkk..kkk..', '.krrrkkSSSk.', 'krwwrrSSSSSk', 'krwrrrSSSSSk', 'krrrrrSSSSSk', '.krrrrSSSSk.', '..krrrSSSk..', '...krrSSk...', '....krSk....', '.....kk.....', '............'],
  empty: ['............', '..kkk..kkk..', '.kSSSkkSSSk.', 'kSSSSSSSSSSk', 'kSSSSSSSSSSk', 'kSSSSSSSSSSk', '.kSSSSSSSSk.', '..kSSSSSSk..', '...kSSSSk...', '....kSSk....', '.....kk.....', '............'],
  arrow: ['........kkkk', '.......ksswk', '........kssk', '.......nkksk', '......nnk.kk', '.....nnk....', '....nnk.....', 'kk.nnk......', 'krknk.......', 'krrkk.......', 'krrrk.......', '.kkkk.......'],
  broken: ['............', '.......kkkk.', '.......kssk.', '......nkksk.', '.....nn..kk.', '....n.......', '.......n....', '..k..nn.....', '.krknn......', '.krrk.......', '.krrrk......', '..kkk.......'],
  arrows: ['..k...k...k.', '.ksk.ksk.ksk', '.ksk.ksk.ksk', '..n...n...n.', '..n...n...n.', '.kkkkkkkkkk.', '.kyyyyyyyyk.', '.kkkkkkkkkk.', '..n...n...n.', '.rnr.rnr.rnr', '.rnr.rnr.rnr', '.r.r.r.r.r.r'],
  speed: ['............', '.ww..kkkk...', 'wwwwkbbbbk..', '.wwwkbbbbk..', '..wwkbbbbk..', '....kbbbbkk.', '...kbbbbbbbk', '...kbwwbbbbk', '...kkkkkkkkk', '...kyyyyyyyk', '....kkkkkkk.', '............'],
  armor: ['............', '.kkk....kkk.', 'kssskkkksSSk', 'ksswsssssSSk', '.kswssssSSk.', '.kswsyysSSk.', '.kswsyysSSk.', '.kssssssSSk.', '..ksssssSk..', '..kssssSSk..', '...kkkkkk...', '............'],
  wings: ['............', 'kk........kk', 'kwk......kwk', 'kwwk.kk.kwwk', 'kwwwkyykwwwk', 'kwwwkyykwwwk', 'kwcwkyykwcwk', '.kwwwkkwwwk.', '.kcwwkkwwck.', '..kcwkkwck..', '...kk..kk...', '............'],
  mallet: ['............', '.kkkkkkkk...', 'knnnnnnnnk..', 'kntnnnnnNk..', 'kntnnnnnNk..', 'knnnnnnNNk..', '.kkkkkkkk...', '....kttk....', '.....kttk...', '......kttk..', '.......kttk.', '........kkk.'],
  lion: ['..OOOOOOOO..', '.OooooooooO.', 'OooyyyyyyooO', 'OoyyyyyyyyoO', 'OoykyyyykyoO', 'OoykyyyykyoO', 'OoyyyyyyyyoO', 'OoyywkkwyyoO', 'OooywwwwyooO', '.OooyyyyooO.', '..OOOOOOOO..', '............'],
  eagle: ['............', '...kkkkkk...', '..kwwwwwwk..', '.kwwwwwwwwk.', '.kwkwwwwkwk.', '.kwkwwwwkwk.', '.kwwwyywwwk.', '..kwyyyywk..', '.kbkyyyykbk.', 'kbbbkyykbbbk', 'kbBbbkkbbBbk', '.kk......kk.'],
  dragon: ['..y......y..', '..yk....ky..', '..kggggggk..', '.kggggggggk.', '.kgkggggkgk.', '.kgkggggkgk.', '.kggggggggk.', 'kgggkggkgggk', 'kgttttttttgk', '.kggttttggk.', '..kkkkkkkk..', '............'],
  cloak: ['............', '....kkkk....', '...kvvvvk...', '..kvVVVVvk..', '..kvVkkVvk..', '..kvVkkVvk..', '..kvvVVvvk..', '.kvvvvvvvvk.', '.kvVvvvvVvk.', 'kvvVvvvvVvvk', 'kvVvvVVvvVvk', '.kkkkkkkkkk.'],
  crown: ['............', 'kk...kk...kk', 'kyk.kyyk.kyk', 'kyykkyykkyyk', 'kyyyyyyyyyyk', 'kywyyrryybyk', 'kyyyyrryyyyk', 'kYYYYYYYYYYk', '.kkkkkkkkkk.', '..v.vvvvv...', '.vvv....v...', '..v.vvvvv...'],
  bomb: ['........yo..', '.......k.y..', '......kk....', '...kkkkkk...', '..kddddddk..', '.kdwwdddddk.', '.kdwddddddk.', '.kddddddddk.', '.kddddddddk.', '..kddddddk..', '...kkkkkk...', '............'],
  freeze: ['.....cc.....', '..c..cc..c..', '.c.c.cc.c.c.', '..cc.cc.cc..', '....cwwc....', 'cccccwwccccc', 'cccccwwccccc', '....cwwc....', '..cc.cc.cc..', '.c.c.cc.c.c.', '..c..cc..c..', '.....cc.....'],
  fence: ['kk........kk', 'kSk..yy..kSk', 'kSk.yy...kSk', 'kyyyyyyyyyyk', 'kSk.yyy..kSk', 'kSk...yy.kSk', 'kyyyyyyyyyyk', 'kSk..yyy.kSk', 'kSk.yy...kSk', 'kSk.y....kSk', 'kSk......kSk', 'kk........kk'],
  banana: ['............', '.......kk...', '......kNk...', '......kyk...', '.....kyyk...', '....kyyyk...', '...kyyyykk..', '..kyyykyyyk.', '.kyyyk.kyyyk', 'kyyYk...kyYk', 'kYYk.....kkk', '.kk.........'],
  chick: ['............', '....kkkk....', '...kyyyyk...', '..kyyyyyyk..', '..kykyykyk..', '..kyyooyyk..', '.kyyyooyyyk.', 'kyyyyyyyyyyk', 'kyYyyyyyyYyk', '.kyyyyyyyyk.', '..kkkkkkkk..', '...o....o...'],
  swap: ['............', '...p........', '..pp........', '.ppppppppp..', '..pp.....pp.', '...p......p.', '.b......b...', '.bb.....bb..', '..bbbbbbbbb.', '........bb..', '........b...', '............'],
  magnet: ['............', '.kkkk..kkkk.', '.kssk..kssk.', '.kssk..kssk.', '.krrk..krrk.', '.krrk..krrk.', '.krrrkkrrrk.', '.kRrrrrrrRk.', '..kRrrrrRk..', '...kkkkkk...', '............', '............'],
  sword: ['.........kk.', '........kswk', '.......ksswk', '......ksswk.', '.....ksswk..', '....ksswk...', '.k.ksswk....', 'kykkswk.....', '.kyykk......', '.kkyyk......', 'knnkk.......', '.kk.........'],
  bow: ['....kkk.....', '....sknkk...', '....s.knnk..', '....s..knk..', '.r..s...knk.', 'rnnnnnnnnsss', '.r..s...knk.', '....s..knk..', '....s.knnk..', '....sknkk...', '....kkk.....', '............'],
  sling: ['.kk......kk.', 'knnk....knnk', 'knNk....kNnk', '.knnrrrrnnk.', '.knNkddkNnk.', '..knnkknnk..', '...knnnnk...', '....knnk....', '....knNk....', '....knNk....', '....knNk....', '.....kk.....'],
  c4: ['............', '...k....k...', '..kkkkkkkk..', '.krrkttkrrk.', '.krrkttkrrk.', '.krrkttkrrk.', '.krkkkkkkrk.', '.krkggggkrk.', '.krkkkkkkrk.', '.krrkttkrrk.', '..kkkkkkkk..', '............'],
  jump: ['.....kk.....', '....kwwk....', '...kwwwwk...', '..kwwwwwwk..', '.kwwwwwwwwk.', '.kkkwwwwkkk.', '...kwwwwk...', '...kwwwwk...', '...kwwwwk...', '...kwwwwk...', '...kkkkkk...', '............'],
  eye: ['............', '............', '...kkkkkk...', '.kkwwwwwwkk.', 'kwwwkkkkwwwk', 'kwwkkwwkkwwk', 'kwwkkkkkkwwk', 'kwwwkkkkwwwk', '.kkwwwwwwkk.', '...kkkkkk...', '............', '............'],
  ko: ['............', '..kkkkkkkk..', '.kwwwwwwwwk.', 'kwkwkwwkwkwk', 'kwwkwwwwkwwk', 'kwkwkwwkwkwk', 'kwwwwwwwwwwk', '.kwwwkkwwwk.', '..kwwwwwwk..', '..kwkwwkwk..', '...kkkkkk...', '............'],
};

const cache = new Map();
/** 图标 → 带缓存的小画布 */
export function iconCanvas(id) {
  if (cache.has(id)) return cache.get(id);
  const g = ICONS[id], c = document.createElement('canvas');
  c.width = c.height = 12;
  const x = c.getContext('2d');
  g.forEach((r, j) => [...r].forEach((ch, i) => { if (PAL[ch]) { x.fillStyle = PAL[ch]; x.fillRect(i, j, 1, 1); } }));
  cache.set(id, c);
  return c;
}
const urls = new Map();
export function iconURL(id) {
  if (!urls.has(id)) urls.set(id, iconCanvas(id).toDataURL());
  return urls.get(id);
}
