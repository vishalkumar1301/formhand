# Guide: build the user's experience bank

The experience bank (`me/experience-bank.md`) holds **every true point about every job** the user has had, in one file. Tailored resumes pick from it, and `score_job` matches jobs against it. Nothing goes on a resume that is not in the bank. So it must be complete, and it must be true.

## When

- During onboarding, after the basics. It takes 15–30 minutes. If the user is short on time, do a quick first version from their resume (step 1 only) and deepen it later.
- Any time later, when the user remembers or mentions new work: add it to the bank first, with their OK.

## Steps

1. **Start from what exists.**
   - Read the resume PDF in `basics.resumePath`.
   - If they have them, ask for their LinkedIn "Experience" text and older resumes too.
   - Put every point into the bank word for word, under the right job.
2. **Check the fixed facts with the user** for each job: the exact job title, employer, start and end month, and city. These must match what a background check finds. Never change them to fit a job post.
3. **Deepen it, one job at a time, newest first.** Ask short questions, a few at a time, and wait for the answers:
   - What did you build or work on? Your own work, or the team's?
   - What technologies did you use, in this job only?
   - Any numbers: users, requests, records, money, time saved, % improved, team size?
   - Problems you fixed in production? Performance or scale work?
   - Testing, CI/CD, monitoring, on-call?
   - Mentoring, leading, working with product or customers?
   - Anything you are proud of, or that won an award or a customer?

   Write each answer as a point: **action + what and how + result**, one or two lines.
4. **Keep the user's real scope.**
   - If they "worked on the team that built X", write that. Do not write "built X".
   - Keep numbers exactly as the user gives them ("about 90%", not "90%+").
   - If you are not sure what they did, ask.
5. **Fill the Technical Skills section** with only the skills the user says they have used.
6. **Side projects and education** go at the end.
7. **Show the user** each job's points when you finish that job. They correct them, and then you go on.

## File format

```markdown
# Experience Bank — <Full Name>

## Technical Skills
**Languages** — ...
**Backend** — ...
**Frontend** — ...
**Data** — ...
**Testing** — ...
**Cloud and DevOps** — ...
**AI** — ...

---

## <Employer> — <Exact Job Title>
*<Month YYYY> – <Month YYYY or Present> · <City, Province/State>*

- <point>
- <point>

---

## Side Projects
- **<Name>** — <what it is; stack>.

## Education
### <Degree> — <School>
*<YYYY> – <YYYY> · <City, Country>*
```

## After it is written

- Update the scoring setup with `save_scoring`: the career start date (the first job's start), the career end (empty if still working), the main languages, two core-stack groups (for example backend and frontend), and acceptable locations.
- Then `score_job` works.
