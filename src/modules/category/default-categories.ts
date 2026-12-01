import { CategoryKind } from 'src/database/enums/category-kind.enum';

export type DefaultCategory = {
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  children?: { name: string; icon: string; tracksItems?: boolean }[];
};

/**
 * The starter set every new user gets. Users can rename, recolor or delete
 * any of them afterwards. Subcategories share their parent's color.
 *
 * The migration that seeded existing users keeps its own frozen copy, so
 * editing this list only affects users registered from now on.
 */
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  {
    name: 'Food & Dining',
    icon: '🍽️',
    color: '#ef4444',
    kind: CategoryKind.EXPENSE,
    children: [
      { name: 'Groceries', icon: '🛒', tracksItems: true },
      { name: 'Restaurants', icon: '🍴' },
      { name: 'Coffee & Snacks', icon: '☕' },
    ],
  },
  {
    name: 'Transportation',
    icon: '🚗',
    color: '#3b82f6',
    kind: CategoryKind.EXPENSE,
    children: [
      { name: 'Fuel', icon: '⛽' },
      { name: 'Public Transport', icon: '🚆' },
      { name: 'Parking', icon: '🅿️' },
      { name: 'Taxi', icon: '🚕' },
    ],
  },
  {
    name: 'Housing',
    icon: '🏠',
    color: '#0ea5e9',
    kind: CategoryKind.EXPENSE,
    children: [
      { name: 'Rent & Mortgage', icon: '🔑' },
      { name: 'Utilities', icon: '⚡' },
      { name: 'Internet & Phone', icon: '🌐' },
      { name: 'Home & Garden', icon: '🪴' },
    ],
  },
  {
    name: 'Shopping',
    icon: '🛍️',
    color: '#f59e0b',
    kind: CategoryKind.EXPENSE,
    children: [
      { name: 'Clothing', icon: '👕' },
      { name: 'Electronics', icon: '💻' },
      { name: 'Household', icon: '🧴' },
    ],
  },
  {
    name: 'Entertainment',
    icon: '🎬',
    color: '#8b5cf6',
    kind: CategoryKind.EXPENSE,
    children: [
      { name: 'Subscriptions', icon: '📺' },
      { name: 'Going Out', icon: '🎟️' },
      { name: 'Hobbies', icon: '🎨' },
    ],
  },
  {
    name: 'Health',
    icon: '💊',
    color: '#10b981',
    kind: CategoryKind.EXPENSE,
    children: [
      { name: 'Pharmacy', icon: '💊' },
      { name: 'Doctor', icon: '🩺' },
      { name: 'Fitness', icon: '🏋️' },
    ],
  },
  { name: 'Travel', icon: '✈️', color: '#06b6d4', kind: CategoryKind.EXPENSE },
  {
    name: 'Education',
    icon: '📚',
    color: '#6366f1',
    kind: CategoryKind.EXPENSE,
  },
  {
    name: 'Personal Care',
    icon: '💇',
    color: '#ec4899',
    kind: CategoryKind.EXPENSE,
  },
  {
    name: 'Gifts & Donations',
    icon: '🎁',
    color: '#f43f5e',
    kind: CategoryKind.EXPENSE,
  },
  {
    name: 'Kids & Pets',
    icon: '🧸',
    color: '#a855f7',
    kind: CategoryKind.EXPENSE,
  },
  {
    name: 'Fees & Taxes',
    icon: '🏦',
    color: '#64748b',
    kind: CategoryKind.EXPENSE,
  },
  { name: 'Other', icon: '📦', color: '#6b7280', kind: CategoryKind.EXPENSE },
  { name: 'Salary', icon: '💼', color: '#16a34a', kind: CategoryKind.INCOME },
  {
    name: 'Freelance',
    icon: '🧑‍💻',
    color: '#22c55e',
    kind: CategoryKind.INCOME,
  },
  {
    name: 'Investment Income',
    icon: '📈',
    color: '#15803d',
    kind: CategoryKind.INCOME,
  },
  { name: 'Refunds', icon: '↩️', color: '#4ade80', kind: CategoryKind.INCOME },
  {
    name: 'Gifts Received',
    icon: '🎁',
    color: '#86efac',
    kind: CategoryKind.INCOME,
  },
  {
    name: 'Other Income',
    icon: '💰',
    color: '#84cc16',
    kind: CategoryKind.INCOME,
  },
];
