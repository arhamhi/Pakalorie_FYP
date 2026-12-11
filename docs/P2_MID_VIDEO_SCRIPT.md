# Pakalorie - P2 Mid Demo Video: Recording Plan and Voiceover Script

- Target length: 4:00 (hard limit 4:00). Record the screen first, silently, then record the voiceover over it.
- P2 Mid weight: scenes 5a, 5b and 5c are 1:45 of the 4:00 (44%). Everything else is a quick tour of the earlier modules.
- Pace: about 150 words per minute. Each scene shows its word count so you can check your timing.

Total voiceover: about 476 words. P2 Mid scenes: 105 of 240 seconds.

## Before you record

1. Laptop DNS: in Chrome turn on Settings > Privacy and security > Security > Use secure DNS > Google, so the backend address resolves. Test one scan before recording.
2. Open the app in Chrome (http://localhost:52132 or https://milocplusplus.github.io/pakalorie-app/). Press F12, switch on the device toolbar and pick a phone size (about 390 x 844) so it looks like a phone app. Zoom 100%.
3. Make a brand-new account for the recording (use a new email) so sign-up and onboarding are real. Enter weight 70 kg: then a 30-minute walk adds exactly 123 kcal, which matches the script.
4. Have one clear photo of a desi dish saved on the laptop (haleem gave 300 kcal in our tests). If your dish gives other numbers, say those numbers instead of the ones in the script.
5. Do a full dry run, including the chat and Live scan. If a part fails, skip it and use the fallback line under that scene.
6. Live scan needs a camera. Record it either on an Android phone (screen recorder) or on the laptop webcam pointed at a food photo on your phone screen. Test it first: it has never run on a real camera.
7. Scene 5c is not in the app. Open the report PDF at Table 5.3 (the quantisation table), or ml/reports/quantization.md, and record that.
8. Recording tool: Windows Game Bar (Win + Alt + R) or OBS, 1080p, 30 fps, microphone off. Close other tabs, turn off notifications, move slowly and pause one second after each tap.
9. Do NOT show: Google sign-in (not set up on the web version), any red error screen, the streak number, or the .env file.

---

## Scenes

### Scene 1 - Introduction  (0:00-0:15, 15 s, 36 words)

**Record on:** Laptop

**On screen:**
- Welcome screen of the app: logo and the Create account / Sign in buttons.

**Voiceover:**

> This is Pakalorie, a calorie tracker built for Pakistani food. Take a photo of your meal and it gives you the calories. I will walk through the whole app, then the three new P2 Mid modules.

### Scene 2 - Sign up and onboarding  (0:15-0:40, 25 s, 48 words)

**Record on:** Laptop

**On screen:**
- Tap Create account. Type the new email and a password, submit.
- Go through onboarding quickly: goal, age, gender, height and weight (70 kg), activity level.
- Pause on the screen that shows the calculated daily calorie target.
- Tap Continue on the plan screen, then finish the name and permissions screens.

**Voiceover:**

> I create a new account with email and password. Login runs on Firebase, and my profile is saved in the cloud, so it follows me to any device. Onboarding asks for my goal, age, gender, height, weight and activity level, and calculates my daily calorie target from them.

### Scene 3 - Home screen  (0:40-1:00, 20 s, 29 words)

**Record on:** Laptop

**On screen:**
- Home tab. Hover over the calories-left ring, the eaten and target numbers, and the protein, carbs and fat bars.
- Tap the water plus button once.

**Voiceover:**

> This is the home screen. The ring shows calories left today, with protein, carbs and fat below it. Water is one tap. Everything here updates from what I log.

### Scene 4 - Scan a meal  (1:00-1:40, 40 s, 75 words)

**Record on:** Laptop

**On screen:**
- Tap the camera button to open Scan. Choose the gallery button and pick the dish photo.
- Wait for the result. Pause on the dish name, confidence and the calories and macros.
- Point out the label that says the numbers come from the database.
- Choose Lunch and tap the log button. Go back to Home and show the numbers updated.
- Quick shot: Profile > Settings > the recognition engine choice (Claude or YOLOv8). Do not change it.

**Voiceover:**

> Now the main feature, scanning a meal. I choose a photo of haleem. The app names the dish, then looks it up in our own Pakistani food database and builds the calories and macros from real rows, with a label that shows where the numbers come from. In Settings I can choose the recognition engine: Claude vision, or our own trained YOLOv8 model. I log it as lunch, and the home screen updates straight away.

*If it fails:* If the scan fails, say: "When the server is slow the app shows a clear error, and I can try again." Then retry once. If it still fails, record this scene later.

### Scene 5a - P2 Mid, Module 8: calorie compensation and charts  (1:40-2:25, 45 s, 91 words)  **P2 MID**

**Record on:** Laptop

**On screen:**
- Home: zoom on the Today's budget card.
- Tap Log activity, choose Walking, type 30, tap Add. Show the budget rise by about 123 kcal and the line that explains it.
- Point at the small text: "Estimates only, not medical advice".
- Open Trends (Profile > Trends). Show the Macro Split card with its percentages, then the calorie chart.

**Voiceover:**

> Module 8 is calorie compensation. This budget card shows today's goal. I log a thirty minute walk. The app estimates the calories burned from the activity, my weight and the time, so about one hundred and twenty calories are added, and the card explains why. After a heavy day, the surplus from the last three logged days is spread over the next days, capped at fifteen percent and never below twelve hundred calories. On the Trends screen, the new macro split shows how my calories divide between protein, carbs and fat.

*Note:* The carry-over only appears on a later day, after meals on earlier days, so do not try to show it. Describe it in the voiceover only.

### Scene 5b - P2 Mid, Module 9: live recognition  (2:25-2:55, 30 s, 60 words)  **P2 MID**

**Record on:** Android phone or webcam

**On screen:**
- Open Scan. Tap Live at the top left, so it turns to Live: on.
- Point the camera at a food photo. Hold steady for about five seconds.
- Show the overlay: dish name and percentage, the milliseconds and frames per second, and the words YOLOv8 on server.
- If it shows Maybe and Low confidence, keep that in the shot.

**Voiceover:**

> Module 9 is live recognition. I turn on Live and point the camera at food. Every frame goes to our YOLOv8 model on the server, and the best guess appears with its confidence, the delay and the frame rate, about one result a second. When the model is not sure it says maybe, so it never pretends to be certain.

*If it fails:* If the camera does not work, replace the scene with a still of the Live overlay from a test run, and say "this is a screenshot from a test run".

### Scene 5c - P2 Mid, Module 7: model quantisation  (2:55-3:25, 30 s, 65 words)  **P2 MID**

**Record on:** Laptop, report PDF

**On screen:**
- Open the report PDF at Table 5.3 (Quantisation results), or ml/reports/quantization.md.
- Slowly highlight, row by row: 6.89 MB, then 1.89 MB for static INT8, then the accuracy column (0.700, 0.663).
- Last, point at the dynamic INT8 row (1.79 MB, 6.6 ms, 0.592).

**Voiceover:**

> Module 7 is quantisation. We compressed the model to eight bit integers. The static version is about three point six times smaller, one point nine megabytes instead of six point nine, runs just as fast on a CPU, and loses about three point seven points of top-one accuracy. The simpler dynamic version loses almost eleven points and is slower, so we do not recommend it.

### Scene 6 - Chat, search and the rest  (3:25-3:40, 15 s, 24 words)

**Record on:** Laptop

**On screen:**
- Open the Ustad chat tab, type a short question such as: I have 500 calories left, what should I eat for dinner? Show the reply.
- Flash past Search, the calendar log and the water tab (about two seconds each).

**Voiceover:**

> There is also Ustad, our AI coach, who answers using my calories left and goal. Plus food search, a calendar log and water tracking.

*If it fails:* Test the chat once before recording. If it fails, skip the chat shot and say only: "There is also food search, a calendar log and water tracking."

### Scene 7 - Honest close  (3:40-4:00, 20 s, 48 words)

**Record on:** Laptop

**On screen:**
- Back on the Home screen, or the Welcome screen.

**Voiceover:**

> To be honest about the limits: recognition accuracy is fifty eight percent, below our eighty five percent target, and Urdu, health sync and the retrieval part of the coach are still to come. But the pipeline from photo to grounded calories works from end to end. Thank you.
