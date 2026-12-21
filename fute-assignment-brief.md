# FUTÉ Full-Stack AI Developer Practical Assessment

**Candidate brief · 100 marks**  
**Source:** FUTÉ Services — Recruitment Assessment, v1.0

This document captures the assignment brief and its requirements in Markdown. It is separate from the engineering plan.

---

## 1. Assignment

Build a small web application called **FuteOne** (originally titled *Project Change Desk* in the brief) for a fictional real-estate developer.

The intended workflow:

1. Design uploads a revised project brief.
2. AI identifies changes.
3. Marketing and Sales see the impact.
4. An authorised reviewer approves the change.

The product must support **two independent client organisations using one reusable codebase**.

- Use only the synthetic information in the assignment brief.
- Do not use real client files.

## 2. Time and permitted tools

- Suggested build time: **6 hours**.
- Live review: **30 minutes**.
- Submit within an agreed **48-hour window**.
- State the actual hours spent and identify incomplete features.
- AI coding assistants, public documentation and open-source libraries are allowed.
- You must be able to explain and modify your own submission live.
- Disclose AI assistance and third-party code.

## 3. Technology expectations

| Area | Expectation |
|---|---|
| Frontend | React or Next.js; an equivalent is acceptable with an explanation |
| Backend | Python or Node.js |
| Database | Persistent relational database; PostgreSQL preferred |
| Local database alternative | SQLite is acceptable for a local demo, with an explanation of how migration would work |
| AI | Integrate the OpenAI API |
| Deployment | Deploy to a cloud platform such as AWS, Azure or Google Cloud, or equivalent managed hosting |

**API key requirements**

- Use a restricted test API key provided by HR or agreed in advance.
- Never expose API keys in browser code or the repository.

**Priority:** Correct workflow, security and maintainability matter more than elaborate visual design. Production-grade BIM/CAD comparison is not expected.

---

## 4. Identity and data

Create two fictional organisations, **Alpha** and **Beta**, with separate projects.

### Required seeded test accounts

- Alpha Designer
- Alpha Reviewer
- Alpha Marketing
- Beta Reviewer

### Access and role requirements

- Login must work.
- Users can access only their own organisation.
- Designers can upload documents.
- Reviewers can approve or reject changes.
- Marketing users can view approved changes and relevant alerts.
- Permissions must be enforced on the server, not only in the user interface.

## 5. Document and AI workflow

### Document upload and versioning

- Upload two TXT files or text-based PDFs for the same project.
- Store the original content, version number, uploader and timestamp.
- Show previous versions.
- Do not overwrite previous versions.

### AI change summary

Use OpenAI to return a structured change summary containing:

- Old value.
- New value.
- Evidence from both document versions.
- Affected department.
- A short suggested action.

Clearly label uncertain or inferred impacts.

### Review and approval

- Provide a pending-review screen.
- A reviewer can approve or reject a change with a comment.
- Keep the decision history.
- Only approved changes become current and visible in the approved-change feed.

### Notifications

Create in-app alerts for affected departments after approval.

External email or WhatsApp integration is **not required**.

## 6. Reliability and reuse

- Handle invalid files, missing data and AI timeouts without crashing.
- Preserve the pending state and allow retry.
- Store credentials in environment variables.
- Provide simple configuration for organisation name, branding or approval settings.
- Demonstrate onboarding Beta without copying the codebase.
- Include at least:
  - One small automated test for access control.
  - One small automated test for workflow or AI parsing.

---

## 7. Synthetic test data

Use these exact sample documents. Save each as a separate TXT file.

### Alpha · Project A · Version 1

```text
Project: Cedar Heights (fictional).
Entrance facade: limestone.
Clubhouse area: 1,200 sqm.
Sales gallery opening: 15 March 2027.
Apartment mix: 2 and 3 BHK.
```

### Alpha · Project A · Version 2

```text
Project: Cedar Heights (fictional).
Entrance facade: terracotta.
Clubhouse area: 1,350 sqm.
Sales gallery opening: 22 March 2027.
Apartment mix: 2 and 3 BHK.
```

### Beta · Project B · Version 1

```text
Project: Maple Court (fictional).
Entrance facade: brick.
Clubhouse area: 800 sqm.
Sales gallery opening: 10 April 2027.
```

---

## 8. Submission checklist

Submit the following:

- [ ] Working cloud URL, with restricted access or a temporary demo.
- [ ] Test account details shared securely.
- [ ] Git repository link with commit history.
- [ ] README containing setup steps, environment variable names and an architecture sketch.
- [ ] Database schema or migration.
- [ ] Test commands.
- [ ] Known limitations.
- [ ] Short notes on AI usage.
- [ ] Approximate AI API costs.
- [ ] Deployment notes.
- [ ] No live credentials included in the repository.

A short recording or screenshots may be provided as backup, but these are optional. **The live demonstration is mandatory.**

If cloud deployment or AI credentials are unavailable:

- State the blocker.
- Show local execution.
- Understand that the affected requirements will remain unverified until demonstrated.

---

## 9. Live demonstration

**Duration: 30 minutes. The candidate must drive the demonstration.**

| Time | Demonstration |
|---|---|
| 5 minutes | Explain the architecture and database model. |
| 10 minutes | Log in as Alpha Designer, upload both versions, run AI comparison and show pending changes. Log in as Reviewer, approve a change and display Marketing alerts. |
| 5 minutes | Attempt to access an Alpha project as Beta Reviewer through a direct URL or API and demonstrate denial. Show what happens when a non-reviewer attempts approval. |
| 5 minutes | Demonstrate a small live change selected by the interviewer, such as a new status filter or validation rule. Explain and test the change. |
| 5 minutes | Explain deployment, failure handling and how to onboard 100 organisations without separate codebases. |

## 10. Discussion questions

Be prepared to explain:

1. How is organisation isolation enforced in database queries and API requests?
2. What happens if the AI invents a change?
3. How do you ensure an approval cannot be bypassed?
4. Where are API keys stored?
5. How would you diagnose an AI timeout or cloud outage?
6. How do you estimate API costs and prevent excessive usage?
7. How would another developer run, test and maintain this application?
8. What would you improve before an enterprise release?

## 11. Evaluation

The assessment covers:

- Functionality.
- AI integration.
- Security.
- Reusable architecture.
- Cloud deployment.
- Tests.
- Ownership.

**A working demo matters more than a polished interface.**

---

## Quick requirement checklist

Use this as a compact final verification list before submission.

### Product workflow
- [ ] Designer can upload two versions of a project document.
- [ ] Original document content and version metadata are preserved.
- [ ] AI returns structured changes with evidence from both versions.
- [ ] Uncertain or inferred impacts are labelled.
- [ ] Reviewer can approve or reject with a comment.
- [ ] Decision history is retained.
- [ ] Only approved changes appear in the approved-change feed.
- [ ] Affected departments receive in-app alerts after approval.

### Identity and security
- [ ] Alpha and Beta are separate organisations.
- [ ] All four required test accounts are seeded.
- [ ] Login works.
- [ ] Users cannot access another organisation's data.
- [ ] Server-side role permissions are enforced.
- [ ] A non-reviewer cannot approve or reject.

### Reliability and reuse
- [ ] Invalid files are handled safely.
- [ ] Missing data is handled safely.
- [ ] AI timeouts do not crash the application.
- [ ] Pending state is preserved and retry is possible.
- [ ] Credentials are stored in environment variables.
- [ ] Beta can be configured/onboarded without copying the codebase.
- [ ] Automated access-control test exists.
- [ ] Automated workflow or AI-parsing test exists.

### Submission and demo
- [ ] Cloud URL or documented local blocker.
- [ ] Test accounts shared securely.
- [ ] Repository and commit history.
- [ ] README, architecture sketch and environment variable instructions.
- [ ] Database schema/migration and test commands.
- [ ] Limitations, AI usage, approximate costs and deployment notes.
- [ ] 30-minute live demonstration is ready.
