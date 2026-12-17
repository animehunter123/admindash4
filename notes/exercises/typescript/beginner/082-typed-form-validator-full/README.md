
# 082 — Mini-Project: Form Validator

## Concept

A small validation library built from a Validator type, Record, and string unions.

## Task

Assemble a signup validator: a Record mapping each field name to an array of validators, a validate function returning per-field error arrays, and rules for name, email, and age fields. Type every piece.

## Starter

```typescript
// TODO: define Validator, the rules Record, and validate()
interface SignupValues { name: string; email: string; age: string; }
let values: SignupValues = { name: '', email: '', age: '' };
```

## Hints

- Record with SignupValues' keys keeps the rules aligned with the form.
- validate runs each field's validators and collects the non-null errors.
- String checks like includes('@') are enough for the email rule at this level.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


