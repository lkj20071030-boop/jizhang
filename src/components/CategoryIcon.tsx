import {
  ArrowLeftRight,
  BookOpen,
  Briefcase,
  Bus,
  CircleEllipsis,
  Coffee,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  Moon,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Utensils,
  Wallet,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { Category } from '@/domain/models';
import { cn } from '@/lib/utils';

const ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  sun: Sun,
  moon: Moon,
  cart: ShoppingCart,
  bus: Bus,
  'shopping-bag': ShoppingBag,
  home: Home,
  wifi: Wifi,
  'heart-pulse': HeartPulse,
  'book-open': BookOpen,
  'gamepad-2': Gamepad2,
  gift: Gift,
  receipt: Receipt,
  wallet: Wallet,
  'badge-percent': Receipt,
  briefcase: Briefcase,
  'rotate-ccw': RotateCcw,
  'arrow-left-right': ArrowLeftRight,
  'refresh-cw': RefreshCw,
  'circle-ellipsis': CircleEllipsis,
};

const CATEGORY_ICON: Record<string, string> = {
  cat_meal: 'utensils',
  cat_meal_breakfast: 'sun',
  cat_meal_lunch: 'utensils',
  cat_meal_dinner: 'moon',
  cat_meal_supper: 'moon',
  cat_meal_snack: 'coffee',
  cat_transport: 'bus',
  cat_shopping: 'shopping-bag',
  cat_home: 'home',
  cat_telecom: 'wifi',
  cat_medical: 'heart-pulse',
  cat_study: 'book-open',
  cat_fun: 'gamepad-2',
  cat_social: 'gift',
  cat_fee: 'receipt',
  cat_salary: 'wallet',
  cat_bonus: 'badge-percent',
  cat_parttime: 'briefcase',
  cat_redpacket: 'gift',
  cat_refund: 'rotate-ccw',
  cat_other_expense: 'circle-ellipsis',
  cat_other_income: 'circle-ellipsis',
  cat_transfer: 'arrow-left-right',
  cat_neutral: 'refresh-cw',
};

export function CategoryIcon({
  category,
  size = 'md',
  className,
}: {
  category?: Category;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const iconKey = category ? (CATEGORY_ICON[category.id] ?? category.icon ?? 'circle-ellipsis') : 'circle-ellipsis';
  const Icon = ICON_MAP[iconKey] ?? CircleEllipsis;
  const color = category?.color ?? '#64748b';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full',
        size === 'md' ? 'h-10 w-10' : 'h-8 w-8',
        className,
      )}
      style={{ backgroundColor: `${color}1f`, color }}
    >
      <Icon className={size === 'md' ? 'h-[18px] w-[18px]' : 'h-4 w-4'} strokeWidth={1.8} />
    </span>
  );
}
