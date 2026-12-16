/** How a number is written on screen. Charts receive the name, because functions cannot cross from server to client components. */
export type NumberStyle = "money" | "percent" | "ratio" | "price";

const money = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const price = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat("en-US");

export const formatMoney = (value: number) => money.format(value);
export const formatPrice = (value: number) => price.format(value);
export const formatWhole = (value: number) => whole.format(value);
export const formatRatio = (value: number) => `${value.toFixed(2)}×`;
/** Two decimals with a real minus sign, for ratios such as Sharpe. */
export const formatDecimal = (value: number) =>
  value.toFixed(2).replace("-", "−");

/** 0.0512 becomes "+5.12%". The sign is always shown except for zero. */
export function formatPercent(value: number, digits = 2): string {
  const text = (Math.abs(value) * 100).toFixed(digits);
  if (Number(text) === 0) return `${text}%`;
  return `${value > 0 ? "+" : "−"}${text}%`;
}

/** 1234.5 becomes "+1,235". */
export function formatSignedMoney(value: number): string {
  const text = money.format(Math.abs(value));
  if (text === "0") return text;
  return `${value > 0 ? "+" : "−"}${text}`;
}

export function formatNumber(value: number, style: NumberStyle): string {
  switch (style) {
    case "money":
      return formatMoney(value);
    case "percent":
      return formatPercent(value);
    case "ratio":
      return formatRatio(value);
    case "price":
      return formatPrice(value);
  }
}

/** Which colour a signed number gets. */
export type Tone = "up" | "down" | "flat";

export function toneOf(value: number): Tone {
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "flat";
}
