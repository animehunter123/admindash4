
# 060 — Filter and Map the Inbox

## Concept

A list comprehension can transform and filter at once: [expr for x in xs if cond].

## Task

From a list of email subject lines, build a list of the urgent ones in uppercase, where urgent means the subject contains the word 'urgent' in any case.

## Starter

```python
subjects = ['Hello', 'URGENT: server', 'Lunch?', 'urgent: invoice']
# TODO: build the uppercase urgent list
print(subjects)
```

## Hints

- Test membership with 'urgent' in subject.lower().
- Apply .upper() in the expression part, not the condition.
- Compare your one-liner with a plain loop to check it matches.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


