---
version: 1
slug: "src-pages-dashboard-jsx"
primary_target: "src/pages/Dashboard.jsx"
related_targets: ["src/components/StudyTimer.jsx","src/components/Sidebar.jsx"]
---

Scope: StudyFlow signed-in app shell and every app page (Dashboard first), plus Login/Landing/Invite branding. Mode: Operate.

Audience/job: a student at their desk starting and tracking focus sessions. Task: start a session in one move, read today and this week at a glance. Constraint: app logic unchanged.

## Direction contract

THESIS: StudyFlow is a physical study desk. Each page is a desk surface with real objects on it; it refuses the dashboard-of-same-cards default.

OWN-WORLD: Canvas #F2F0ED desk, white paper sheets raised with soft offset shadows, orange #F97316 anodised hardware (keys, knobs, selected cards, timer body), peach #FFDFC2 wells, ink #252525 type. Recessed tracks for progress, raised pucks for controls, engraved mono scale markings only on dials and rulers. Night desk: graphite #1B1A19 desk, same orange objects under lamp light.

STORY: the student sees their focus clock, how far through today and the week they are, and starts or resumes a session immediately.

FIRST VIEWPORT: Dashboard: the sculptural focus clock is the largest object, centre column, with transport keys under it; a week strip of date keys across the top replaces the date picker; four instrument cards (weekly ring gauge, streak LED row, today's focus, schedule) sit above.

FORM: industrial skeuomorphism + sculptural objects + neumorphic wells + paper sheets, per owner's boards. seed: none (pinned) — "StudyFlow as a physical study desk… the 3D clocks should look like independent physical objects sitting on the interface"

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
