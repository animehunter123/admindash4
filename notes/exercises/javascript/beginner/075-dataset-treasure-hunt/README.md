
# 075 — Dataset Treasure Hunt

## Concept

data-* attributes are read and written via element.dataset, with kebab-case names becoming camelCase.

## Task

Product cards carry data-price and data-item-id attributes. On button click, read the clicked card's price and item id from dataset, log a 'bought' line, and set a data-sold attribute on the card.

## Starter

```javascript
<!-- <article class="card" data-price="19" data-item-id="a7">... -->
const card = document.querySelector('.card');
// TODO: read price and itemId from card.dataset
// TODO: set card.dataset.sold = 'yes'
```

## Hints

- data-item-id in HTML is dataset.itemId in JavaScript.
- Dataset values are always strings — convert price before doing maths.
- Writing dataset creates the matching data-* attribute in the HTML.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


