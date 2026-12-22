Build a production-grade, responsive AI Interview Assistant & Answer Evaluation web application inspired by the modern, clean UI/UX of LinkedIn, minimalist developer portfolios, and interactive resume builders. 

### Role & Product Vision
Act as a Senior HR Director, ATS Architect, and Full-Stack Engineer. The app provides structured interview practice, evidence-based rubric evaluation, and actionable career coaching for two roles: **Job Seekers** and **Practice Coaches**.

### Visual Design & UI/UX
- **Aesthetic**: Modern LinkedIn/portfolio-inspired layout—crisp neutral surfaces, subtle borders, soft shadows, high-contrast accessible typography (Inter/Plus Jakarta Sans), and calm slate/indigo accents.
- **Animations**: Smooth Framer Motion / CSS transitions for page switches, card hover states, question generation skeletons, waveform visualizer for voice input, and animated rubric score meters.
- **Layout**: Role-aware dashboard with a persistent sidebar/bottom-nav (responsive on mobile, tablet, desktop). Dedicated screens for each core requirement with search, filters, detail views, inline validation, empty states, and recoverable error banners.
- **Accessibility**: ARIA labels on all interactive controls, keyboard navigation support, and WCAG AA contrast compliance.

### Core Functional Requirements (Build These First)
1. **Role & Difficulty Selection (`/setup`)**: Select target job role (e.g., Frontend Engineer, Full-Stack Developer, Product Manager, HR Specialist), seniority/difficulty (Junior, Mid, Senior, Staff), interview focus (Technical, Behavioral, System Design, HR/Culture), and optional resume/portfolio context paste. Persist selections with validation.
2. **Question Generation (`/session/:id`)**: Generate tailored interview questions based on the selected role, difficulty, and resume context. Display question category, target competency, and estimated time. Allow regenerating or bookmarking questions.
3. **Text or Optional Speech Answers**: Provide a rich text editor with live word count and optional Web Speech API microphone input (with animated recording indicator). **Critical**: If microphone permission is denied or speech API fails/is unsupported, gracefully fall back to the text editor with a clear non-blocking banner. Persist drafts automatically.
4. **Rubric-Based Feedback**: Evaluate submitted answers using a structured HR/ATS rubric (Relevance, STAR Structure, Technical Depth, Clarity & Conciseness, Evidence/Impact). 
   - **Mandatory rule**: Every score MUST cite exact quoted snippets from the user's answer as evidence.
   - **Fairness rule**: Strictly prohibit scoring or referencing any protected traits (age, gender, accent, race, disability, religion, etc.).
5. **Follow-Up Questions**: Automatically generate 1–2 contextual follow-up questions probing gaps or strong points in the user's submitted answer. Allow the user to answer them inside the same session thread.
6. **Practice History (`/history`)**: Persistent, searchable, and filterable log of all sessions (filter by role, difficulty, status, date range, and score). Include detail views showing the full Q&A thread, rubric breakdown, evidence quotes, and status timeline.

### Role-Aware Dashboards & Access Control
- **Job Seeker View**: Focus on personal progress charts, readiness score, recent sessions, and quick-start practice.
- **Practice Coach View**: Focus on reviewing assigned/seeded candidate sessions, adding coach notes, and filtering candidates by score or status.
- Enforce server-side authorization checks so users can only view/edit records they own (or that belong to their assigned candidates for coaches).

### Data Model & Persistence
Implement persistent storage with a relational schema (SQLite/PostgreSQL via Prisma or equivalent ORM) containing:
- `User` (id, email, name, role: `SEEKER | COACH`, passwordHash)
- `Session` (id, ownerId, roleTitle, difficulty, focusArea, status, overallScore, createdAt, updatedAt)
- `SessionStatusHistory` (id, sessionId, fromStatus, toStatus, changedBy, changedAt)
- `Question` (id, sessionId, parentQuestionId [nullable for follow-ups], prompt, competency, orderIndex, createdAt)
- `Answer` (id, questionId, ownerId, mode: `TEXT | SPEECH`, content, transcriptConfidence, createdAt, updatedAt)
- `Rubric` (id, name, version, criteriaJson)
- `Evaluation` (id, answerId, rubricId, overallScore, status, evaluatedAt)
- `Feedback` (id, evaluationId, criterionName, score, evidenceQuote, actionableTip, isProtectedTraitFree: true)

### Seeded Fictional Data & Test Accounts
Seed the database with clearly marked fictional data (keep separate from real records):
- Job Seeker Account: `alex.seeker@demo.local` / `DemoPass123!`
- Practice Coach Account: `priya.coach@demo.local` / `CoachPass123!`
- At least 4 completed/in-progress sessions with questions, answers, follow-ups, evaluations, evidence-cited feedback, and status history.

### Error Handling, Security & Validation
- Validate all inputs and uploads (strict size/type limits) on both client and server.
- Never expose API keys or secrets in client bundles; provide a `.env.example` template.
- Handle simulated network failures with retry buttons and optimistic draft preservation so no answer is lost.
- Provide sandbox/mock AI evaluator service if external LLM API keys are absent, so the app works end-to-end immediately upon startup.

### Verification & Deliverables
After building:
1. Run automated unit/integration tests covering: evidence-cited feedback, zero protected-trait scoring, speech-to-text fallback, authorization boundaries, invalid inputs, and network failure recovery.
2. Provide a clean `README.md` with setup instructions, `.env.example`, database schema diagram, API endpoint docs, and test account credentials.