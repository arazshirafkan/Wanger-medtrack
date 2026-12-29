# MedTrack User Research Plan

**Status:** planned, not yet conducted. No interview, survey, usability result, or market statistic is claimed in this document.

## Research objective

Validate whether MedTrack solves a frequent, meaningful problem for people managing recurring medication routines, and identify the smallest trustworthy experience that makes them return.

## Primary hypothesis

People with recurring medication schedules will return to a daily home screen when it answers three questions quickly:

1. What is scheduled today?
2. What have I personally recorded?
3. What still needs my attention, without the app pretending to know whether a dose was taken?

## Initial participant groups

- **Core users:** adults who independently manage at least one recurring medication routine.
- **Care coordinators:** people who help another adult organize routines, with that person's consent.
- **Health organizers:** people who regularly prepare for appointments or keep measurements and documents.

Recruitment must not depend on a particular diagnosis, medicine, age group, country, or healthcare system. Do not recruit minors for the first round.

## Round 1: discovery interviews

Target: 8–12 participants, 25–35 minutes each. Aim for at least six core users; include caregivers and health organizers only as supplementary perspectives.

Ask about recent behavior, not hypothetical enthusiasm:

- Walk me through the last time you had to remember or verify a medication routine.
- What did you use, and where did it fail?
- What happens when you are unsure whether you already recorded something?
- How do you currently prepare for an appointment?
- Which health details do you refuse to put in an app?
- Who, if anyone, should be able to see selected information, and how should access end?
- What would make you stop using a tool like this?

Do not ask participants to disclose diagnoses, medication names, doses, medical records, or other sensitive details. If a participant volunteers them, do not copy them into research notes.

## Round 2: moderated usability

Use fictional accounts and fictional medication data only. Test the same tasks on a phone-sized viewport and desktop:

1. Explain what MedTrack does after seeing the Today screen for five seconds.
2. Add a fictional recurring medication using a 24-hour schedule.
3. Find today's next scheduled occurrence.
4. Record a user-reported status and explain what that record means.
5. Find an unrecorded past occurrence and explain why it is not automatically proof of a missed dose.
6. Find the privacy and sharing controls.
7. Explain how to stop a reminder or revoke a shared access grant.

Observe without coaching first. Record task completion, time, misclicks, confusion, and participant wording. Do not collect screen recordings containing real personal data.

## Decision thresholds

Treat these as product decision gates, not claims about current performance:

- At least 80% of core tasks completed without moderator help.
- At least 80% correctly distinguish "not recorded" from "missed" after using the product.
- At least 70% can find today's next scheduled action within 20 seconds.
- No unresolved critical privacy, consent, or dose-status misunderstanding.
- At least five of eight core users describe a specific recurring situation in which they would reopen the app.

If a safety-critical misunderstanding appears, stop the test, record it, and fix the wording or interaction before expanding recruitment.

## Instrumentation and privacy

Collect only product events needed to measure usability and reliability:

- onboarding started/completed;
- medication form started/saved (never log medication name, strength, instructions, or schedule);
- Today opened;
- dose status action selected (never include medication identity);
- reminder permission enabled/disabled;
- report export initiated;
- sharing invitation accepted/revoked.

Do not send health content, document names, free-text instructions, AI prompts, or medication identifiers to analytics. Make analytics opt-in where required and document retention and deletion.

## International validation

Do not assume Persian-first research represents an international market. Run separate English LTR sessions with participants in at least two healthcare/cultural contexts before claiming international usability. Validate date formats, 12/24-hour preference, decimal separators, units, timezone behavior, medication terminology, and privacy expectations. Translation review must be done by fluent reviewers familiar with healthcare language, not machine translation alone.

## Research output template

For each finding record:

- participant group and anonymized ID;
- observed behavior or verbatim non-sensitive wording;
- task and context;
- severity (critical / high / medium / low);
- frequency across participants;
- confidence and alternative explanations;
- product decision, owner, and verification test.

Separate observed evidence from assumptions. Never convert a small convenience sample into a claim of market demand.
