# Questions for Strava Developer Support

_To send via the developer support form (https://developers.strava.com) or the Developer
Program contact. Fill in the Client ID before sending. Background in
`docs/plaene/monetarisierung.md`, section 1._

---

**Subject:** Policy questions before submitting Kudos Care (Client ID: ______) for review

Hello Strava Developer Team,

I run Kudos Care, a bike maintenance app. Users track wear of their bike components
(chain, tires, brake pads, …) by kilometres, days and weather. Strava is an optional
integration: users can import their rides from Strava, and rides recorded in our own
ride recorder or imported from GPX/FIT files can be uploaded to Strava. The app is
currently at an athlete capacity of 10 and I would like to submit it for review. Before I
do, I want to make sure it complies with the API Agreement and the API Policy effective
June 1, 2026. I would be grateful for a written answer to the following questions.

**1. Storing activities (Policy §5.5 and §6.2)**
We store each imported activity (date, distance, simplified route, streams) for as long
as the user stays connected. From it we compute how many kilometres each component has
done. The user sees this data only in their own account. Both are deleted when the user
disconnects or deletes their account (Policy §7.4), and when an activity is deleted on
Strava (webhook, §6.3).
- Is this storage compliant, or does the 7-day cache limit in §6.2 apply to it?
- What exactly counts as a "Persistent Index" in §5.5?

**2. Data derived from Strava activities**
Per component, we keep derived figures such as total kilometres and weather-weighted
kilometres. May we keep these figures while the user is connected? If the user
disconnects, we delete the Strava activities but keep the component's kilometre total, so
that a worn chain does not suddenly show as new. Is keeping that total after a disconnect
allowed?

**3. Weather data (Policy §5.13 and §6.2)**
With the user's explicit, opt-in consent, we send the start coordinates (rounded to about
1 km) and the start time of an activity to the Open-Meteo weather API. We store only the
weather values. Is this allowed with the user's consent, or does it count as providing
Strava Data to a third party?

**4. AI (Policy §5.3)**
Our reading of §5.3 is that no Strava Data, and nothing derived from it, may go to a
language model. This applies even for a text shown only to the same user, and even with
consent. Since June we have therefore disabled all AI texts that involve Strava activities
or figures derived from them. Please confirm:
- (a) Is this reading correct?
- (b) Is AI still fine for data that did not come through the Strava API? This covers rides
  recorded in our own app and uploaded to Strava afterwards, as well as bike make and model
  typed in by the user.

**5. Ride recorder (Agreement §7.1, Policy §5.2)**
Kudos Care contains a simple ride recorder (speed, power, wind, aerodynamics). Recorded
rides can be uploaded to Strava. There is no feed, no segments, no leaderboards and no
social features. Is a recorder of this kind considered "competitive to Strava"?

**6. Paid subscription (Policy §5.8)**
We plan an optional subscription for features Strava does not offer: weather-weighted
component wear details, next-ride wear forecasts, aerodynamic (CdA) analysis and
multiple wheelsets. Importing from Strava, uploading to Strava, the ride list and safety
warnings stay free for everyone. Is this compliant with §5.8?

**7. Attribution**
- (a) Garmin (Policy §4.4): for activities recorded on a Garmin device, we show the device
  name (e.g. "Garmin Edge 530") next to the ride. Is that sufficient, or is a specific
  format or logo required?
- (b) Our interface is in German. Must the link text remain "View on Strava" in English,
  or may it be translated?

**8. App name (Policy §4.1)**
The app is called "Kudos Care". "Kudos" is also the name of a Strava feature. Does Strava
consider "Kudos" a Strava Mark, or confusingly similar to one? We want to settle this before
publishing in the app stores.

**9. Subscription requirement (Policy §3.3)**
Which subscription requirements apply to a Standard Tier application? Do the app's end
users need a Strava subscription to connect, or only the developer?

**10. Review**
Is there anything specific you need from us for the athlete capacity review beyond the
screenshots of where Strava data appears and of the "Connect with Strava" button?

Thank you very much.

Kind regards,
______
