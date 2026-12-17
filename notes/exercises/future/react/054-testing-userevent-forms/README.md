
# 054 — userEvent: Typing Like a Human

## Concept

userEvent simulates realistic interaction sequences (typing, clicking) including focus, unlike fireEvent's raw dispatch.

## Task

Test a login form with userEvent: type an email and password, click submit, and assert the success callback received exactly the typed values; also test that submit is disabled with an empty password.

## Starter

```jsx
import userEvent from '@testing-library/user-event';
test('submits typed values', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<LoginForm onSubmit={onSubmit} />);
  // TODO: await user.type(...), user.click(...), expect(onSubmit)...
});
```

## Hints

- userEvent.setup() then await each interaction — they are async.
- Find inputs by label: getByLabelText(/email/i).
- vi.fn() (or jest.fn()) records calls for the assertion.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


