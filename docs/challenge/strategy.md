# Competition strategy

Rules read on 2026-12-14 (last updated 2026-12-09): [AWS Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas). Submissions close **15 Jan 2027, 11:59 PM PT**. Target: submit by **8 Jan**.

## Category: #personal-expression

| Category               | Official description                                                                          | Fit                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Personal expression    | Apps that help people create and share, like a digital portfolio builder                      | **Direct match.** The app builds a public portfolio of what you shared and a shareable yearly story, image and post.                             |
| Social good            | Measurable improvement for underserved communities in education, health or climate resilience | No. Helping tech communities is positive but not measurable improvement for an underserved group; claiming it would be a stretch judges can see. |
| Daily life enhancement | Makes everyday life easier                                                                    | Weak: a once-a-year task.                                                                                                                        |
| Workplace efficiency   | Helps teams get more done                                                                     | No: individual, not team productivity.                                                                                                           |
| Commercial potential   | Built with a business in mind                                                                 | No: free, open source, no business model.                                                                                                        |

Wording to keep the fit obvious everywhere (article, video, README): "create and share" + "portfolio". Name the user: a volunteer in a tech community (meetup organizer, open-source contributor, speaker) who wants to share their year without turning it into a stats contest.

## Scoring (25% each) and how we answer it

| Criterion                            | Our evidence                                                                                                                                                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technical innovation and originality | Authorization in Postgres RLS on the new Amplify Gen 3 backend; SSRF-safe importers; deterministic images with no storage; a sandbox that runs the whole product without an account. The idea itself: a year in review that refuses to count. |
| Craft and execution                  | Live URL, demo that works without the database, 91 unit + 7 RLS + 14 e2e tests (axe at 3 widths), CI, README that lets anyone run it.                                                                                                         |
| Usefulness and impact                | One named user and one job: "share what I gave back this year, with links people can use, in minutes".                                                                                                                                        |
| Creativity and storytelling          | The story is one sentence (below) and the video is built around one moment: the card appearing with real links.                                                                                                                               |

## Lessons from my earlier challenges, applied

Sources: my notes on the **AWS 10,000 AIdeas Challenge** (AWS Announcements Hub, not selected) and the **DEV Weekend Challenge** (real-time raffle, not selected).

| Lesson                                                                            | What it means here                                                                                                                                                                                       |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A niche or "meta" tool for AWS people loses against a broad human story (AIdeas). | Never frame this as a tool for AWS or cloud people. The user is anyone who volunteers in a community: organizers, speakers, open-source contributors, people who write guides. Tech-first, not AWS-only. |
| Great architecture does not replace an impact narrative (both).                   | RLS, SSRF protection and deterministic images go in the "how it's built" part of the article. The opening, the title and the first 60 s of the video talk about people and recognition.                  |
| Emotional hook, not a functional title (AIdeas).                                  | Submission title idea: "There is no score for generosity: a year in review for people who give back".                                                                                                    |
| One sentence people remember (Weekend).                                           | "What did you give back this year? Not how many commits: what you shared, with a link anyone can follow."                                                                                                |
| One magic feature, two supporting ones (Weekend).                                 | Magic: the yearbook card made from real links. Supporting: imports that suggest (never decide) and the public profile with its timeline. Everything else stays out of the video.                         |
| Zero friction for judges (Weekend winners gave demo credentials).                 | Demo profile and `/try` need no account and work even if the backend is paused.                                                                                                                          |
| Show what visitors can create, not a single item.                                 | The home hero shows the real generated yearbook image and the profile with its timeline.                                                                                                                 |
| Public code helps credibility (Weekend).                                          | Public MIT repo, required anyway.                                                                                                                                                                        |
| Don't trade sleep for a deadline (Weekend).                                       | Feature freeze 3 Jan; video and article are scheduled work, not last-night work.                                                                                                                         |

## Ship gate risks

- Backend paused (7 idle days on Basic) → keep-alive workflow + demo and sandbox that don't need the database.
- Compute allowance (5 vCPU-hours including builds) → static marketing pages, few deploys during judging, no deploys in the last days before evaluation.
- AI scoring system must reach the app → no login wall for the demo, server-rendered pages, `robots.txt` allows `/`, `/u/` and `/try`.
