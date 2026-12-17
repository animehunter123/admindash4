

These are the eudashboard2 v3.17 seeds, kept for reference only.
The runtime loads ONLY backend/seed/admindash4.json.






Note (v0.0.37): `kanban.json` here is the pre-multi-board shape —
one board's `columns` at the top level, with the old `desc` card
field. It is reference only; a live file in that shape is wrapped
into `kanban.boards[0]` ("Main Board") by the v22→v23 schema
step, and `desc` was renamed to `contents` back in v18→v19.


