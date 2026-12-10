# Spec: Wedding Week Invites v1

Labels: `ready-for-agent`
Working name: TBD

## Problem Statement

A wedding week, especially for South African Muslim and Indian families, isn't one event. It's a run of functions (mehndi, games night, reception, walima), each with its own guest list, plus an announcement such as the nikah that everyone is told about but nobody RSVPs to. Today families manage this with spreadsheets and dozens of hand-typed WhatsApp broadcasts. The bride's and groom's families each keep their own lists, often in different places, and each has an agreed number of seats per function that nobody can track. Households get invited twice, seat limits are blown without anyone noticing, some guests are told about the wrong functions, and on the week of the wedding nobody knows the real headcount for the caterer.

## Solution

A mobile-first web app where the wedding owner sets up the wedding week once: the functions, which ones are announcements only, the sides (bride's, groom's, and any extra like "couple's friends") and each side's seat quota per function. Each side's admins add their own households, choose how many seats each household gets for each function, and get warned when they go over quota or add a household another side already has. When a side is ready, it sends every guest a single WhatsApp from the app's verified business number. The message is built from the chosen greeting style and lists only that guest's functions, each in its own tone, with the announcements and a personal RSVP link. Guests tap the link, see only their functions, RSVP per function up to their seat count, and can change their answer until the deadline. Hosts see live headcounts per function and per side, can nudge everyone who hasn't replied with one tap, are prompted to notify guests when a function changes, and can export the numbers for the caterer.

## User Stories

### Wedding owner: setup
1. As a wedding owner, I want to create a wedding with the couple's names and an RSVP deadline, so that everything else hangs off one wedding.
2. As a wedding owner, I want to log in with a one-time code sent to my WhatsApp, so that I don't need to remember a password.
3. As a wedding owner, I want to add functions with a name, date, time, venue and dress code, so that guests know where to be and what to wear.
4. As a wedding owner, I want to mark a function as "announcement only", so that it's included in every invite with no RSVP and no seats.
5. As a wedding owner, I want to choose a tone for each function (Islamic, formal, warm and casual), so that a games night reads casually and the reception reads formally.
6. As a wedding owner, I want to choose a greeting style for the whole wedding (Islamic, formal, warm and casual), so that the top of every invite fits our family.
7. As a wedding owner, I want the bride's side and groom's side created by default, so that I don't have to set up the obvious.
8. As a wedding owner, I want to add extra sides such as "couple's friends", so that guests who belong to neither family have a home.
9. As a wedding owner, I want to rename or remove a side that has no guests, so that I can fix setup mistakes.
10. As a wedding owner, I want to set each side's seat quota for each invite function, so that the agreed split between families is recorded.
11. As a wedding owner, I want only me to be able to change functions and quotas, so that the sides can't quietly give themselves more seats.
12. As a wedding owner, I want to invite admins to a side by phone number, so that the bride's mum and sister can both manage the bride's side.
13. As a wedding owner, I want to remove an admin, so that access can be taken away.
14. As a wedding owner, I want to see every side's full guest list, so that I have the whole picture.
15. As a wedding owner, I want to edit and send for any side, so that I can step in if a side is stuck.

### Side admin: guest list
16. As a side admin, I want to log in with a WhatsApp code, so that it's as easy as opening WhatsApp.
17. As a side admin, I want to see only my side's guests in full, so that the other family's list stays private.
18. As a side admin, I want to see the other sides' headcounts per function, so that I know where things stand overall without seeing names.
19. As a side admin, I want to add a household with a name, WhatsApp number and household size, so that I can build my list quickly.
20. As a side admin, I want to import many households at once by pasting from a spreadsheet or contacts, so that I don't type 200 names by hand.
21. As a side admin, I want South African numbers in any common format (082…, +27…, with spaces) to be understood, so that imports just work.
22. As a side admin, I want invalid numbers flagged on import, so that I can fix them before sending.
23. As a side admin, I want to tick which invite functions a household is invited to, so that each guest gets the right list.
24. As a side admin, I want a newly ticked function to default to the full household size, so that the common case is one tap.
25. As a side admin, I want to lower a household's seats for a specific function (Walima 5, Reception 2), so that split households are handled.
26. As a side admin, I want to invite or uninvite my whole side to a function in one action, so that big functions are quick to set up.
27. As a side admin, I want to see my used seats against my quota for each function as I work, so that I know how much room I have.
28. As a side admin, I want a warning when my invited seats go over my quota for a function, so that I can cut back or ask the owner for more.
29. As a side admin, I want the quota warning to warn without blocking, so that I'm not stuck when the families have agreed an exception.
30. As a side admin, I want a warning when I add a phone number already on another side's list, so that we don't double-invite a household.
31. As a side admin, I want a duplicate household to receive only one combined invite, so that guests aren't confused.
32. As a side admin, I want a duplicate household's seats to count against the side that added them first, so that quotas stay fair.
33. As a side admin, I want to search and filter my list (by function, by RSVP status, not yet sent), so that I can find people fast.
34. As a side admin, I want to remove a household, with a confirmation, so that mistakes are easy to fix without accidental deletes.

### Sending
35. As a side admin, I want to preview the exact WhatsApp message each household will get, so that I can check it before sending.
36. As a side admin, I want the message to show only the functions that household is invited to, with seats per function, so that it's personal and accurate.
37. As a side admin, I want every message to include all announcements (such as the nikah), so that everyone is told about it.
38. As a side admin, I want to send invites to all my unsent households in one action, so that sending 200 invites takes seconds.
39. As a side admin, I want to send to a single household, so that late additions can be invited.
40. As a side admin, I want to see each invite's status (queued, sent, delivered, read, failed), so that I know who actually got it.
41. As a side admin, I want failed sends flagged with the reason (for example, not on WhatsApp), so that I can contact those guests another way.
42. As a side admin, I want sends beyond the daily WhatsApp limit to queue automatically and go out the next day, so that a big list still goes out without me managing it.
43. As a side admin, I want a household invited to more functions after its first invite to be sent an update covering only the change, so that they aren't spammed with the full invite again.
44. As a side admin, I want to send a reminder with one tap to everyone on my side who hasn't replied, overall or for one function, so that I can chase people without typing.

### Changes after sending
45. As a wedding owner, when I change a function's date, time or venue after invites have gone out, I want to be asked whether to notify the invited households, so that guests aren't left with stale details.
46. As a wedding owner, I want the change notification to go only to households invited to (or told about) that function, so that others aren't bothered.
47. As a wedding owner, I want removing a function that has invites to warn me how many households are affected, so that I don't silently cancel on people.

### Guest: RSVP
48. As a guest, I want to open my RSVP page from the link in WhatsApp without installing anything or logging in, so that replying takes seconds.
49. As a guest, I want my link to be private and hard to guess, so that nobody else can answer for my household.
50. As a guest, I want to see only the functions I'm invited to, plus the announcements, in date order, so that it's clear what I'm going to.
51. As a guest, I want each function to show the date, time, venue and dress code, so that I have everything in one place.
52. As a guest, I want to see how many seats are reserved for me at each function, so that I know who can come.
53. As a guest, I want to answer attending or can't make it for each function, so that I can go to some and not others.
54. As a guest, I want to choose how many people are coming, up to my seats for that function, so that the hosts get an exact number.
55. As a guest, I want to add dietary needs or a note for the couple, so that the caterer and family know.
56. As a guest, I want announcements shown with "no reply needed", so that I don't think I've missed something.
57. As a guest, I want a clear confirmation after I submit, so that I know it worked.
58. As a guest, I want to change my RSVP until the deadline, so that I can update my plans.
59. As a guest, after the deadline, I want to see my answers with a message to contact the family, so that I know why I can't edit.
60. As a guest, I want the page to work well on a cheap Android phone on mobile data, so that every relative can use it.

### Hosts: responses
61. As a host, I want live headcounts per function (confirmed, declined, pending) for my side and in total, so that I can plan.
62. As a host, I want to see each household's answer for each function, along with dietary notes, so that I can follow up.
63. As a host, I want to edit a household's RSVP for them (including after the deadline), so that answers given over the phone get recorded.
64. As a host, I want to export headcounts and guest answers per function as CSV, so that I can send them to the caterer and venue.
65. As a host, I want each export row to include side, household, phone, invited seats, status, attending count and dietary notes, so that it's useful as-is.

### Business (you, the app operator)
66. As the operator, I want weddings created during the pilot to be free, so that I can onboard 3 to 5 real weddings without payments.
67. As the operator, I want to see every wedding's guest count and messages sent, so that I can track WhatsApp costs and later set pricing tiers.
68. As the operator, I want all WhatsApp templates (greeting styles and the reminder, update and change-notice messages) managed in one place, so that Meta approvals are easy to track.

## Implementation Decisions

**Platform and stack**
- A mobile-first web app that can be added to the home screen; native store apps come later by wrapping the same app. Guests never install anything.
- Next.js on Vercel, with Supabase for Postgres, auth and row-level security. Free tiers for the pilot. All the code is built and maintained with Claude Code.

**Modules**
- **Wedding core:** a pure domain module with no database or network, holding every business rule. Its interface:
  - Seat accounting: seats used per side per function, compared to quota, with an over-quota warning (warn, never block).
  - Duplicate detection: phone numbers normalised to E.164 (SA default +27) and matched across sides. The first side to add a household owns its seats, and the household gets one combined invite.
  - Visibility: what a given viewer (owner, a side's admin, a guest) may see. Side admins see their own households in full and other sides as headcounts only.
  - Message composition: given a wedding, a household and a message kind (invite, invite update, reminder, change notice), produce the template name and its fill-in values. The greeting comes from the wedding's style, one line per invited function in that function's tone, all announcements, seats per function, and the RSVP link.
  - RSVP rules: answers allowed only for invited non-announcement functions. Attending count is from 1 up to that function's seats. Editable by the guest until the deadline (Africa/Johannesburg end of day); hosts can always edit.
  - Change impact: given an edit to a function, which households should be offered a notification.
- **Messenger:** an interface for sending a template message to a phone number and receiving status updates. The real implementation uses the Meta WhatsApp Cloud API (utility templates). A fake implementation records messages for tests and local development.
- **Send queue:** sends go through a queue that respects the messaging limit. Unverified starts at 250 unique recipients per rolling 24 hours, and the limit is configurable as it grows. Overflow carries to the next window. Delivery, read and failure webhooks update invite status.
- **Auth:** phone number plus a one-time code sent as a WhatsApp authentication template. Hosts (owner and side admins) are accounts. Guests are not accounts; they reach their household's RSVP page through an unguessable token.
- **Host UI:** setup (wedding, functions, sides, quotas, admins), guest list (the tick-grid and seat steppers from the MVP, with quota bars), send (preview, bulk send, statuses, reminders), and responses (headcounts, per-household answers, CSV export).
- **Guest UI:** the RSVP page from the MVP. Functions and announcements in date order, attending or not per function, a seat stepper, a dietary note, and a confirmation.

**Data shape** (extended from the MVP prototype)
- Wedding: couple names, RSVP deadline, greeting style, owner.
- Function: wedding, name, date, time, venue, dress code, kind (`invite` | `announcement`), tone.
- Side: wedding, name. Quota: side × invite function → seats.
- Side admin: side × account.
- Household: wedding, owning side, name, phone (E.164), size, RSVP token, dietary note.
- Invitation: household × invite function → seats (1..household size). Removing it removes any RSVP for that function.
- RSVP: household × invite function → attending yes/no, count, updated at, updated by (guest/host).
- Message: household, kind, template, status (queued/sent/delivered/read/failed), provider id, error, timestamps.

The MVP prototype encoded the core rule this way. Seats are tracked per function, not per household:

```
household.inv   = { [functionId]: seats }     // 1..household.size
household.rsvp  = { [functionId]: { a: 'yes'|'no', n } }  // n ≤ inv[functionId]
function.kind   = 'announce' → never in inv/rsvp, included in every message
```

**Access rules**
- Owner: everything in the wedding.
- Side admin: full read and write on their side's households, invitations, RSVPs and sends. Read-only on functions. Headcounts only for other sides.
- Guest token: read their household's invited functions and the announcements; write their own RSVPs until the deadline.
- Enforced in Supabase row-level security, with the rules mirrored in the wedding core visibility function.

**WhatsApp**
- Three greeting styles (Islamic, formal, warm and casual) are pre-approved as utility templates, plus templates for the invite update, reminder, change notice and login code.
- Start unverified (250 unique recipients a day). No company registration is needed for the pilot.

## Testing Decisions

- Good tests check external behaviour through the highest seam: give the wedding core a wedding state and an action, and assert the result (warnings, visible data, the composed message, whether an RSVP is accepted). They don't assert on internals.
- **Seam 1, the wedding core:** most tests live here, covering quota warnings at, over and under the limit; duplicate phone detection across number formats; seat ownership on duplicates; visibility for owner, side admin and guest; message composition per style, tone and kind, including announcements and split seats; RSVP acceptance before and after the deadline and over the seat limit; and change-impact targeting.
- **Seam 2, the messenger:** tests use the fake messenger to check that sending, queueing past the daily limit, retries and status updates behave correctly, with no real WhatsApp calls.
- Prior art: the codebase is new, so there's none yet. The MVP prototype's behaviour (split seats, announcement handling, per-function headcounts) is the reference for expected results.
- No browser or end-to-end tests in v1.

## Out of Scope

- Door check-in by QR scan (a later paid add-on)
- Individually named guests, name cards and seating plans
- Payments and pricing tiers (free pilot; tiered per-wedding pricing comes after)
- Native iOS and Android store apps
- RSVP by WhatsApp reply buttons (the web link only)
- Automatic scheduled reminders (owner-triggered only)
- Fully custom invite wording per wedding
- Wedding planner or venue accounts running several weddings
- Meta business verification and company registration (needed only to grow past the starter limits)

## Further Notes

- Existing MVP prototype (HTML, browser-only storage): https://claude.ai/artifact/DQHXc7UyeN26EBnEDhwEmy. It shows the guest grid, split seats, announcements, the send preview and the RSVP page.
- Template approval by Meta can take time. Submit the templates early, in parallel with the build.
- WhatsApp costs scale with guests × messages (invite, plus any reminders and updates). Track them per wedding during the pilot to set pricing tiers.
- The product name is still to be decided.
