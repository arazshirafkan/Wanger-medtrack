# Wanger MedTrack — Product Positioning and UX Brief

## Product promise

**A calm, dependable home for everyday medication routines and personal health organization.**

MedTrack is not a diagnosis engine, a digital prescription, or a replacement for a clinician. Its job is to make the user's own health information easier to organize, understand, and share deliberately.

## Initial audience

1. **People with recurring medication routines** who need a reliable view of what is scheduled, what they reported, and what still needs their attention.
2. **People coordinating care with someone they trust** who need explicit, limited, revocable sharing rather than informal password sharing.
3. **People preparing for appointments** who need a clear history of user-entered events, measurements, and selected documents.

The first release should optimize for the first audience. Caregiver workflows are a differentiator, not a prerequisite to understanding the product.

## Core job to be done

"When I open MedTrack, I want to know what is scheduled today, record what actually happened, and find the next important health task without searching through multiple screens."

## Product experience

### 1. Today is the home screen

- Show the current date and a clear daily plan.
- Group scheduled occurrences using the timezone stored on each occurrence, not an assumed UTC or browser date.
- Separate recorded events from unrecorded past and future occurrences.
- Make the next action obvious without implying that an unrecorded event means a dose was missed.
- Surface upcoming appointments and the most useful shortcuts.
- Refresh the day boundary while the app remains open.

### 2. Medication management

- Keep medication identity, strength/form, user-entered instructions, and reminder schedule visually distinct.
- Preserve schedule version history.
- Make it clear that schedule data must match a clinician-directed plan.
- Keep taken, skipped, and uncertain as explicit user-reported events.
- Never infer ingestion, recommend catch-up doses, or change a regimen.
- Provide an accessible edit/archive flow and show the schedule timezone.

### 3. Trust and safety

- Use neutral language: "not recorded" is not the same as "missed".
- Explain what a reminder can and cannot guarantee on the current device.
- Keep consent, privacy, and sharing controls discoverable.
- Avoid exposing health details in notifications or analytics by default.
- Keep user-reported data provenance visible in reports and exports.

## International product requirements

- Support Persian RTL and English LTR as first-class layouts, not translated strings pasted into a fixed RTL shell.
- Use locale-aware dates, numbers, labels, and accessible names.
- Store timestamps as instants and retain the IANA timezone used to generate each medication occurrence.
- Avoid country-specific assumptions in medication names, units, and healthcare terminology.
- Keep the visual system responsive from small phones to desktop and respect reduced-motion preferences.
- Target WCAG 2.2 AA for keyboard access, contrast, focus visibility, and screen-reader semantics.

## Success measures for the first three product phases

- A new user can understand the product's promise and reach the medication setup flow without guidance.
- A returning user can identify today's scheduled, recorded, and still-unrecorded occurrences in one glance.
- Users can record a status without navigating away from Today.
- Daily grouping remains correct around midnight and daylight-saving transitions.
- Medication schedule edits preserve the existing version history and never silently rewrite past occurrences.
- No UI copy suggests that a user-reported event proves ingestion or that the app can decide what to do after an uncertain dose.

## Explicit non-goals

- Diagnosis, prescribing, dose calculations, interaction verdicts, emergency triage, or treatment recommendations.
- Automatic changes to medication schedules.
- Claims of guaranteed alarms or clinical monitoring.
- Silent access to caregiver or clinician accounts.

## Current implementation note

The first UX iteration introduces an actionable Today dashboard, a responsive visual layer, keyboard skip navigation, correct main-landmark semantics, and tested chronological selection of upcoming doses and appointments. A privacy-safe user research plan is documented but has not been conducted. The shipped interface remains Persian RTL only; full English LTR localization, complete WCAG 2.2 AA verification, browser/device acceptance, and the remaining medication-entry refinements are still release work. Do not describe the product as fully international or WCAG-conformant until those items are implemented and verified.
