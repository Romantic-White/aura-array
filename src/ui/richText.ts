export type KeywordTone = 'thunder' | 'frost' | 'fire' | 'guard' | 'attack' | 'amp';

const KEYWORD_TONES: Record<string, KeywordTone> = {
  // 雷电系 (紫/靛)
  天雷: 'thunder',
  连锁: 'thunder',
  麻痹: 'thunder',
  紫霄雷: 'thunder',
  紫霄雷印: 'thunder',
  阵眼天雷: 'thunder',
  副天雷: 'thunder',
  感电: 'thunder',
  链雷: 'thunder',
  连锁天雷: 'thunder',
  冰雷交织: 'thunder',
  冰雷碎爆: 'thunder',
  碎霜链雷: 'thunder',
  碎冰链雷: 'thunder',
  雷击连环: 'thunder',
  雷铠: 'thunder',
  伏雷镇杵: 'thunder',
  紫冥灵钟: 'thunder',
  鸣钟: 'thunder',
  紫雷: 'thunder',

  // 冰控系 (冰蓝/青碧)
  玄冰: 'frost',
  玄冰光环: 'frost',
  寒晶折镜: 'frost',
  折射: 'frost',
  减速: 'frost',
  冻结: 'frost',
  冰缓: 'frost',
  霜环: 'frost',
  牵引: 'frost',
  聚怪: 'frost',
  太阴聚涡: 'frost',
  太极阴核: 'frost',
  玄霜裂墨: 'frost',

  // 火焰爆发系 (朱砂红)
  引爆: 'fire',
  自爆: 'fire',
  殉爆: 'fire',
  灼烧: 'fire',
  灼墨: 'fire',
  流火: 'fire',
  流星: 'fire',
  流星雨: 'fire',
  火系: 'fire',
  流火护天: 'fire',
  朱砂星雨: 'fire',
  朱砂涌泉: 'fire',
  炽焰星轮: 'fire',
  离火玄凰: 'fire',
  火凰: 'fire',
  炎爆殉燃: 'fire',
  炎龙剑气: 'fire',
  寒焰蒸爆: 'fire',
  震荡: 'fire',
  爆伤: 'fire',
  范围爆伤: 'fire',
  太阳震爆: 'fire',
  四方震波: 'fire',

  // 护体恢复与青木系 (翠玉绿)
  护盾: 'guard',
  回血: 'guard',
  阵眼: 'guard',
  净墨: 'guard',
  护体: 'guard',
  自愈: 'guard',
  回复: 'guard',
  旋转护盾: 'guard',
  阵眼护盾: 'guard',
  护盾反震: 'guard',
  玄盾法印: 'guard',
  青莲阵盘: 'guard',
  翠竹灵障: 'guard',
  竹篱: 'guard',
  墨毒幽莲: 'guard',
  墨毒: 'guard',
  蚀甲: 'guard',
  青木: 'guard',
  三才三角: 'guard',
  三才六合: 'guard',
  三才小阵: 'guard',

  // 攻伐弹幕与剑宗系 (鎏金/玄青)
  穿透: 'attack',
  分裂: 'attack',
  暴击: 'attack',
  暴击率: 'attack',
  破盾: 'attack',
  破锋: 'attack',
  追踪: 'attack',
  激光: 'attack',
  飞剑: 'attack',
  青瓷飞剑: 'attack',
  回旋剑符: 'attack',
  回旋: 'attack',
  剑宗: 'attack',
  齐射: 'attack',
  月刃: 'attack',
  剑气: 'attack',
  攻伐: 'attack',
  万剑归宗: 'attack',
  剑意分裂: 'attack',
  对角连携: 'attack',
  三环交汇: 'attack',
  多环交汇: 'attack',
  三环贯日: 'attack',
  邻位连珠: 'attack',
  六合星芒: 'attack',
  四象方阵: 'attack',
  四象圣方: 'attack',
  八卦周天: 'attack',
  星芒飞剑: 'attack',
  双月: 'attack',

  // 控制增幅与太极灵枢经济系 (琥珀暖金)
  击退: 'amp',
  破防: 'amp',
  易伤: 'amp',
  提速: 'amp',
  三合一: 'amp',
  升阶: 'amp',
  共鸣: 'amp',
  道韵: 'amp',
  灵石: 'amp',
  快交: 'amp',
  锁轨: 'amp',
  太极: 'amp',
  灵枢: 'amp',
  控场: 'amp',
  虚镜幻灵: 'amp',
  镜像: 'amp',
  太极震荡: 'amp',
  阴阳合璧: 'amp',
  太极阳核: 'amp',
  邻位提速: 'amp',
  星轨光翼: 'amp',
  二阶: 'amp',
  三阶: 'amp',
  三阶仙器: 'amp',
  三环双发: 'amp',
  击破生灵石: 'amp',
  开局奇宝: 'amp',
  聚灵三仪: 'amp',
  阵道真言: 'amp',
};

function resolveTone(word: string): KeywordTone {
  const exact = KEYWORD_TONES[word];
  if (exact) return exact;
  if (word.includes('雷') || word.includes('电')) return 'thunder';
  if (word.includes('冰') || word.includes('霜') || word.includes('冻') || word.includes('减') || word.includes('阴')) {
    return 'frost';
  }
  if (word.includes('火') || word.includes('爆') || word.includes('焰') || word.includes('星') || word.includes('砂')) {
    return 'fire';
  }
  if (word.includes('盾') || word.includes('血') || word.includes('莲') || word.includes('护') || word.includes('回')) {
    return 'guard';
  }
  if (word.includes('剑') || word.includes('穿') || word.includes('刃') || word.includes('射') || word.includes('激')) {
    return 'attack';
  }
  return 'amp';
}

const TOKEN_REGEX = /\[([^\[\]]+)\]|\{([^{}]+)\}/g;
const AUTO_NUM_REGEX =
  /([+\-]?\d+(?:\.\d+)?(?:%|s|×|px|件|枚|名|柄|跳|道|层|段|点|石|格|波|子|次|秒))/g;

function appendPlainWithNumbers(frag: DocumentFragment, plain: string): void {
  let cursor = 0;
  AUTO_NUM_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AUTO_NUM_REGEX.exec(plain)) !== null) {
    if (m.index > cursor) {
      frag.appendChild(document.createTextNode(plain.slice(cursor, m.index)));
    }
    const strong = document.createElement('strong');
    strong.className = 'stat-val';
    strong.textContent = m[1];
    frag.appendChild(strong);
    cursor = AUTO_NUM_REGEX.lastIndex;
  }
  if (cursor < plain.length) {
    frag.appendChild(document.createTextNode(plain.slice(cursor)));
  }
}

/**
 * Safely parses `[keyword]` into colored Xuan-paper badges and `{value}` (plus bare stat values)
 * into bold stat spans. Uses pure DOM node creation (never innerHTML).
 */
export function createRichFragment(template: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(template)) !== null) {
    if (match.index > lastIndex) {
      appendPlainWithNumbers(frag, template.slice(lastIndex, match.index));
    }
    if (match[1] !== undefined) {
      const kw = document.createElement('span');
      kw.className = `kw kw-${resolveTone(match[1])}`;
      kw.textContent = match[1];
      frag.appendChild(kw);
    } else if (match[2] !== undefined) {
      const num = document.createElement('strong');
      num.className = 'stat-val';
      num.textContent = match[2];
      frag.appendChild(num);
    }
    lastIndex = TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < template.length) {
    appendPlainWithNumbers(frag, template.slice(lastIndex));
  }
  return frag;
}

export function renderRichText(target: HTMLElement, template: string): void {
  target.textContent = '';
  target.appendChild(createRichFragment(template));
}
