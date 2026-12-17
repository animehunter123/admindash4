
# 046 — Protected Routes and Redirects

## Concept

A guard component renders <Navigate to='/login'> when unauthenticated, remembering the intended destination in location state.

## Task

Protect the /admin route behind the auth context: logged-out visitors bounce to /login, and after logging in they are sent back to where they were headed (not just home).

## Starter

```jsx
import { Navigate, useLocation } from 'react-router-dom';
function RequireAuth({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  // TODO: Navigate to /login with state={{ from: location }} when !user
  return children;
}
```

## Hints

- location.state.from?.pathname is where login should return to.
- Use replace on the Navigate so the back button behaves.
- The login page reads the same state after a successful login.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


