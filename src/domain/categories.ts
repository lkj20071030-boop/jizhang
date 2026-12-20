import type { Category, MealSlot } from './models';

/**
 * 系统内置分类。system 分类不允许删除，只允许改名和调色。
 * 餐费相关分类带 mealSlot，餐费统计页靠这个字段聚合，不必另建表。
 */
export const DEFAULT_CATEGORIES: Category[] = [
  // 支出
  { id: 'cat_meal', name: '餐饮', kind: 'expense', color: '#f97316', icon: 'utensils', system: true, sortOrder: 10 },
  { id: 'cat_meal_breakfast', name: '早餐', kind: 'expense', parentId: 'cat_meal', mealSlot: 'breakfast', color: '#fb923c', system: true, sortOrder: 11 },
  { id: 'cat_meal_lunch', name: '午餐', kind: 'expense', parentId: 'cat_meal', mealSlot: 'lunch', color: '#f97316', system: true, sortOrder: 12 },
  { id: 'cat_meal_dinner', name: '晚餐', kind: 'expense', parentId: 'cat_meal', mealSlot: 'dinner', color: '#ea580c', system: true, sortOrder: 13 },
  { id: 'cat_meal_supper', name: '夜宵', kind: 'expense', parentId: 'cat_meal', mealSlot: 'supper', color: '#c2410c', system: true, sortOrder: 14 },
  { id: 'cat_meal_snack', name: '零食饮品', kind: 'expense', parentId: 'cat_meal', mealSlot: 'snack', color: '#fdba74', system: true, sortOrder: 15 },
  { id: 'cat_transport', name: '交通出行', kind: 'expense', color: '#3b82f6', icon: 'bus', system: true, sortOrder: 20 },
  { id: 'cat_shopping', name: '购物', kind: 'expense', color: '#a855f7', icon: 'shopping-bag', system: true, sortOrder: 30 },
  { id: 'cat_home', name: '居住水电', kind: 'expense', color: '#14b8a6', icon: 'home', system: true, sortOrder: 40 },
  { id: 'cat_telecom', name: '通讯网络', kind: 'expense', color: '#06b6d4', icon: 'wifi', system: true, sortOrder: 50 },
  { id: 'cat_medical', name: '医疗健康', kind: 'expense', color: '#ef4444', icon: 'heart-pulse', system: true, sortOrder: 60 },
  { id: 'cat_study', name: '学习教育', kind: 'expense', color: '#6366f1', icon: 'book-open', system: true, sortOrder: 70 },
  { id: 'cat_fun', name: '休闲娱乐', kind: 'expense', color: '#ec4899', icon: 'gamepad-2', system: true, sortOrder: 80 },
  { id: 'cat_social', name: '人情往来', kind: 'expense', color: '#f43f5e', icon: 'gift', system: true, sortOrder: 90 },
  { id: 'cat_fee', name: '手续费服务', kind: 'expense', color: '#94a3b8', icon: 'receipt', system: true, sortOrder: 100 },
  { id: 'cat_other_expense', name: '其他支出', kind: 'expense', color: '#64748b', icon: 'circle-ellipsis', system: true, sortOrder: 900 },
  // 收入
  { id: 'cat_salary', name: '工资', kind: 'income', color: '#22c55e', icon: 'wallet', system: true, sortOrder: 10 },
  { id: 'cat_bonus', name: '奖金补贴', kind: 'income', color: '#16a34a', icon: 'badge-percent', system: true, sortOrder: 20 },
  { id: 'cat_parttime', name: '兼职外快', kind: 'income', color: '#4ade80', icon: 'briefcase', system: true, sortOrder: 30 },
  { id: 'cat_redpacket', name: '红包转账', kind: 'income', color: '#fbbf24', icon: 'gift', system: true, sortOrder: 40 },
  { id: 'cat_refund', name: '退款', kind: 'income', color: '#34d399', icon: 'rotate-ccw', system: true, sortOrder: 50 },
  { id: 'cat_other_income', name: '其他收入', kind: 'income', color: '#10b981', icon: 'circle-ellipsis', system: true, sortOrder: 900 },
];

export const FALLBACK_EXPENSE_CATEGORY_ID = 'cat_other_expense';
export const FALLBACK_INCOME_CATEGORY_ID = 'cat_other_income';
export const TRANSFER_CATEGORY_ID = 'cat_transfer';
export const NEUTRAL_CATEGORY_ID = 'cat_neutral';

/** 转账/中性交易使用的虚拟分类，不入 DEFAULT_CATEGORIES，避免出现在分类选择器里 */
export const INTERNAL_CATEGORIES: Category[] = [
  { id: TRANSFER_CATEGORY_ID, name: '账户转账', kind: 'expense', color: '#0ea5e9', icon: 'arrow-left-right', system: true, sortOrder: 990 },
  { id: NEUTRAL_CATEGORY_ID, name: '资金搬运', kind: 'expense', color: '#94a3b8', icon: 'refresh-cw', system: true, sortOrder: 991 },
];

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  supper: '夜宵',
  snack: '零食饮品',
};

export function findCategory(categories: Category[], id: string): Category | undefined {
  return categories.find((c) => c.id === id);
}
