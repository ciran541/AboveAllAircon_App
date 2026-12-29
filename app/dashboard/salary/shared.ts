/** Bits every tab of the Salary page uses. Plain values only: the server page reads this too. */

export const TABS = ['payroll', 'time', 'workers'] as const
export type Tab = (typeof TABS)[number]
export const TAB_COOKIE = 'salary-tab'
export const rememberTab = (tab: Tab) => {
  document.cookie = `${TAB_COOKIE}=${tab}; path=/dashboard/salary; max-age=31536000; samesite=lax`
}
export const isTab = (v: unknown): v is Tab => TABS.includes(v as Tab)

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = (month: number, year: number) => `${MONTHS[month - 1]} ${year}`

const sgd = new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD', minimumFractionDigits: 2 })
export const money = (n: number | string) => sgd.format(Number(n))

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** 9 → "9", 7.5 → "7.5". */
export const plain = (n: number) => String(Number(Number(n).toFixed(2)))
