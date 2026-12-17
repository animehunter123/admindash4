
# 071 — Intl.NumberFormat: Money and More

## Concept

Intl.NumberFormat formats numbers per locale: currency, units, percent and compact notation.

## Task

Format a price in EUR for de-DE and in USD for en-US, a distance in kilometres with unit style, and 1,200,000 in compact notation. Then write a formatPrice(amount, locale, currency) helper that reuses one formatter per currency via a cache object.

## Starter

```javascript
const price = 1234.5;
// TODO: EUR de-DE and USD en-US currency formats
// TODO: unit and compact formats
// TODO: cached formatPrice helper
```

## Hints

- Constructing formatters is relatively expensive — caching them is the realistic pattern.
- Currency needs both style: 'currency' and a currency code; the locale decides symbol placement.
- formatToParts() exists when you need the currency symbol separated from the digits.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


