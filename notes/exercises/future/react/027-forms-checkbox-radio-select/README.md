
# 027 — Checkboxes, Radios and Selects

## Concept

Checkboxes bind to checked (boolean or array membership), radios to a shared value, selects to value — each with its own change semantics.

## Task

Build a pizza order form: size via radio group, toppings via a checkbox ARRAY (add/remove on toggle), crust via select, and a live price summary computed from all three.

## Starter

```jsx
function PizzaForm() {
  const [size, setSize] = useState('medium');
  const [toppings, setToppings] = useState([]);
  // TODO: toggleTopping(name), crust select, price summary
  return <form>{/* ... */}</form>;
}
```

## Hints

- A topping checkbox is checked={toppings.includes(name)}.
- Toggle = includes ? filter it out : append it.
- Radio inputs share name= and each carries its own value=.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


