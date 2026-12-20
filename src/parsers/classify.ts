import type { MealSlot, Transaction } from '@/domain/models';

/**
 * 商户 → 分类规则引擎。
 * 只做「尽力而为」的猜测，结果会在预览页展示，用户可批量修正。
 * priority 越小越优先，避免「美团买药」被误判成餐饮。
 */
interface Rule {
  pattern: RegExp;
  categoryId: string;
  priority: number;
  reason: string;
}

const RULES: Rule[] = [
  // 明确商户，优先级最高
  { pattern: /(大参林|药店|药房|人民医院|医院|诊所|卫生院|口腔|体检|康复)/, categoryId: 'cat_medical', priority: 1, reason: '医药关键词' },
  { pattern: /(滴滴|曹操出行|高德打车|T3出行|首汽约车)/, categoryId: 'cat_transport', priority: 2, reason: '网约车' },
  { pattern: /(城际|铁路|12306|高铁|火车|航空|机票|地铁|公交|客运)/, categoryId: 'cat_transport', priority: 2, reason: '公共交通' },
  { pattern: /(加油|中石化|中石油|停车|高速|ETC|哈啰|青桔|共享单车)/, categoryId: 'cat_transport', priority: 3, reason: '车辆相关' },
  { pattern: /(东职学院|校园卡|食堂)/, categoryId: 'cat_meal', priority: 4, reason: '校园餐饮' },

  // 医药（防止美团买药被判成餐饮）
  { pattern: /(药业|医药|健康|疫苗)/, categoryId: 'cat_medical', priority: 5, reason: '医药关键词' },

  // 餐饮
  { pattern: /(美团|饿了么|外卖)/, categoryId: 'cat_meal', priority: 10, reason: '外卖平台' },
  {
    pattern: /(餐|饭|食|粉|面馆|粥|饺|包子|烧烤|火锅|麻辣烫|米线|快餐|便当|小吃|烘焙|面包|蛋糕|奶茶|咖啡|茶饮|饮品|豆浆|食堂|酒吧|夜酒|夜宵|宵夜|早点|肯德基|麦当劳|星巴克|瑞幸|蜜雪|华莱士|塔斯汀|寿司|披萨)/,
    categoryId: 'cat_meal',
    priority: 11,
    reason: '餐饮关键词',
  },

  // 交通
  { pattern: /(打车|出租|单车|共享|停车费)/, categoryId: 'cat_transport', priority: 12, reason: '出行关键词' },

  // 居住
  { pattern: /(房租|租金|物业|水费|电费|燃气|天然气|供暖|家政|维修)/, categoryId: 'cat_home', priority: 20, reason: '居家关键词' },

  // 通讯
  { pattern: /(话费|流量|中国移动|中国联通|中国电信|宽带|网费)/, categoryId: 'cat_telecom', priority: 21, reason: '通讯关键词' },

  // 购物
  { pattern: /(超市|便利店|美宜佳|7-11|全家|罗森|盒马|沃尔玛|永辉|华润|京东|淘宝|天猫|拼多多|唯品会|苏宁|商城|百货|优衣库|名创优品|超市发)/, categoryId: 'cat_shopping', priority: 30, reason: '零售关键词' },

  // 教育
  { pattern: /(学费|教材|书店|培训|课程|考试|报名费|文具)/, categoryId: 'cat_study', priority: 40, reason: '教育关键词' },

  // 娱乐
  { pattern: /(电影|影城|影院|KTV|游戏|健身|游泳|旅游|景区|门票|演出|会籍|酷狗|音乐|爱奇艺|腾讯视频|优酷|芒果TV|会员充值)/, categoryId: 'cat_fun', priority: 50, reason: '娱乐关键词' },

  // 人情
  { pattern: /(红包|礼金|份子|捐款|公益|慈善|捐赠|慰问)/, categoryId: 'cat_social', priority: 60, reason: '人情往来' },

  // 手续费
  { pattern: /(手续费|服务费|利息|罚息|年费|工本费)/, categoryId: 'cat_fee', priority: 70, reason: '费用关键词' },
];

/** 通用商户名清洗：去掉后缀「(xx店)」「-美团外卖App-xxx」等噪声 */
export function cleanCounterparty(raw: string): string {
  return raw
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/-美团外卖App.*$/i, '')
    .replace(/-\s*\d{10,}.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isMealCategory(categoryId: string): boolean {
  return categoryId.startsWith('cat_meal');
}

/** 按时间推断餐段：<10:30 早餐；10:30-15:00 午餐；16:30-21:30 晚餐；21:30 后夜宵 */
export function mealSlotByTime(occurredAt: string): MealSlot {
  const hour = Number(occurredAt.slice(11, 13));
  const minute = Number(occurredAt.slice(14, 16));
  const minutes = hour * 60 + (Number.isFinite(minute) ? minute : 0);
  if (minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes < 15 * 60) return 'lunch';
  if (minutes < 21 * 60 + 30) return 'dinner';
  return 'supper';
}

export const MEAL_CATEGORY_BY_SLOT: Record<MealSlot, string> = {
  breakfast: 'cat_meal_breakfast',
  lunch: 'cat_meal_lunch',
  dinner: 'cat_meal_dinner',
  supper: 'cat_meal_supper',
  snack: 'cat_meal_snack',
};

export interface ClassifyInput {
  counterparty?: string;
  product?: string;
  txType?: string;
  direction: Transaction['direction'];
  occurredAt: string;
}

export interface ClassifyResult {
  categoryId: string;
  reason: string;
}

/** 文本里明确写了餐段时，优先于时间推断（例如晚上 22 点补记「晚饭」） */
const SLOT_KEYWORDS: Array<{ pattern: RegExp; slot: MealSlot }> = [
  { pattern: /(早饭|早餐|早上吃|早点)/, slot: 'breakfast' },
  { pattern: /(午饭|午餐|中午吃|中饭)/, slot: 'lunch' },
  { pattern: /(晚饭|晚餐|晚上吃)/, slot: 'dinner' },
  { pattern: /(夜宵|宵夜|半夜吃)/, slot: 'supper' },
  { pattern: /(零食|奶茶|咖啡|饮料|小吃|下午茶)/, slot: 'snack' },
];

export function detectSlotFromText(text: string): MealSlot | null {
  return SLOT_KEYWORDS.find((item) => item.pattern.test(text))?.slot ?? null;
}

export function classify(input: ClassifyInput): ClassifyResult {
  const { direction, occurredAt } = input;
  const haystack = [input.counterparty, input.product, input.txType].filter(Boolean).join(' ');

  if (direction === 'transfer') {
    return { categoryId: 'cat_social', reason: '转账交易，默认归入人情往来' };
  }
  if (direction === 'neutral') {
    return { categoryId: 'cat_neutral', reason: '资金搬运' };
  }

  // 收入单独判定，避免「红包」「转账」等词被支出规则误伤
  if (direction === 'income') {
    if (/(工资|薪资|薪水|代发)/.test(haystack)) return { categoryId: 'cat_salary', reason: '工资关键词' };
    if (/(奖金|绩效|补贴|津贴|提成|分红|利息)/.test(haystack)) {
      return { categoryId: 'cat_bonus', reason: '奖金补贴关键词' };
    }
    if (/(兼职|外快|稿费|副业|佣金)/.test(haystack)) return { categoryId: 'cat_parttime', reason: '兼职外快关键词' };
    if (/(退款|退货|退费|返现|报销)/.test(haystack)) return { categoryId: 'cat_refund', reason: '退款报销关键词' };
    if (/(红包|转账|收款|收到|转入|入账|进账|到账)/.test(haystack) || /转账/.test(input.txType ?? '')) {
      return { categoryId: 'cat_redpacket', reason: '红包转账收入' };
    }
    return { categoryId: 'cat_other_income', reason: '未命中规则，默认其他收入' };
  }

  const matched = RULES.slice()
    .sort((a, b) => a.priority - b.priority)
    .find((rule) => rule.pattern.test(haystack));

  if (matched) {
    if (isMealCategory(matched.categoryId)) {
      const slot = detectSlotFromText(haystack) ?? mealSlotByTime(occurredAt);
      return { categoryId: MEAL_CATEGORY_BY_SLOT[slot], reason: `${matched.reason} · 归入${slotLabel(slot)}` };
    }
    return { categoryId: matched.categoryId, reason: matched.reason };
  }

  if (/转账/.test(input.txType ?? '')) {
    return { categoryId: 'cat_social', reason: '微信转账支出，默认人情往来' };
  }

  return { categoryId: 'cat_other_expense', reason: '未命中规则，默认其他支出' };
}

function slotLabel(slot: MealSlot): string {
  return { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', supper: '夜宵', snack: '零食' }[slot];
}
