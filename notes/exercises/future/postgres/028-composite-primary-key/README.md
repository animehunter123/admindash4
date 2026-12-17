
# 028 — Two Keys Are Better Than One

## Concept

A composite primary key enforces uniqueness over a column combination, classic for join tables.

## Task

Build a students_courses enrollment table whose primary key is (student_id, course_id): enroll students, show that re-enrolling in the same course fails but the same student in a new course succeeds.

## Starter

```sql
-- TODO: CREATE TABLE students_courses(student_id int, course_id int, PRIMARY KEY (...))
-- TODO: INSERT enrolments incl. one deliberate duplicate

```

## Hints

- Declare the key at table level: PRIMARY KEY (student_id, course_id).
- The pair must be unique; each column alone may repeat freely.
- Add a grade column to prove the table can still carry payload.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


