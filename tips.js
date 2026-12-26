/* Lamplight's tips: one short answer per question. To add one, copy a line.
   q: the question. a: the steps, in order. go: [tab, kind] for a "Take me there" button. for: "parent" or "stars" hides it from everyone else. */
const TIPS = [
  ["Calendar", [
    { q: "Add something to the calendar", a: ["Tap + at the bottom.", "Type it the way you’d say it, like “Dentist Tuesday at 3”.", "Choose whose calendar, then tap Add to calendar."], go: ["add", "event"] },
    { q: "Change or delete an event", a: ["Tap the event.", "Tap Edit or Delete.", "If it repeats, change it in Google Calendar instead."], go: ["today"] },
    { q: "Get a reminder before an event", a: ["Tap an event that has a time.", "Under Remind on phones, choose how long before, and who gets it.", "That person’s phone needs the ntfy app. See “Get notifications on my phone” below."], go: ["today"] },
    { q: "Add a whole team or school schedule", a: ["Tap +, then Schedule.", "Choose a screenshot of it, or paste the text and tap Find dates.", "Check the dates, choose whose calendar, then tap Add events."], go: ["add", "sched"] },
    { q: "Count down to a trip or birthday", a: ["Tap +, then Countdown.", "Name it and pick the date. It shows on the kitchen board too."], go: ["add", "countdown"] },
    { q: "Move around the calendar faster", a: ["Swipe left or right to change the day, week or month.", "In Month, tap a day to open it."], go: ["today"] }
  ]],
  ["Recipes and meals", [
    { q: "Save a recipe from a YouTube video", a: ["In YouTube, tap Share, then Copy link.", "In Lamplight, tap +, then Recipe, and leave it on Web page.", "Paste the link and tap Read recipe.", "Often only the name and the video come through. If the ingredients are in the video’s description, copy them, choose Paste text instead, and put the link in the YouTube video box.", "Check it, then tap Save to recipes."], go: ["add", "recipe"] },
    { q: "Save a recipe from a website", a: ["Copy the page’s address.", "Tap +, then Recipe. Paste it and tap Read recipe.", "Check it, then tap Save to recipes.", "On Android you can also tap Share on the page and choose Lamplight."], go: ["add", "recipe"] },
    { q: "Save a recipe card or cookbook page", a: ["Tap +, then Recipe, then Photo.", "Lay it flat in good light and take the picture close up.", "Tap Read recipe, fix anything it misread, then save."], go: ["add", "recipe"] },
    { q: "Plan lunch or dinner", a: ["Tap +, then Meal.", "Pick the day, then type the meal or choose a saved recipe.", "It shows on that day on the phone and the kitchen board."], go: ["add", "meal"] }
  ]],
  ["Lists and chores", [
    { q: "Add several things at once", a: ["Open Lists and type them with commas: milk, eggs, bread.", "Tap Add. Each one gets its own line."], go: ["lists"] },
    { q: "Set up the things we always buy", a: ["Open Lists, then Shopping.", "Beside Staples, tap Edit and add them.", "After that, one tap puts a staple on the list."], go: ["lists"] },
    { q: "Fix or delete something on a list", a: ["Tap the ✎ beside it."], go: ["lists"] },
    { q: "Give someone a chore", a: ["Tap +, then Chore.", "Choose who it’s for, the day, and whether it repeats."], go: ["add", "chore"] },
    { q: "Approve chore stars", for: "stars", a: ["When a kid checks off a chore, it waits in Stars.", "A parent opens Stars and OKs it. Then the star counts."], go: ["stars"] },
    { q: "Leave the family a note", a: ["Tap +, then Note.", "It shows on the kitchen board and goes to everyone’s phone. Keep it up for a day, or until it’s removed."], go: ["add", "note"] }
  ]],
  ["School and photos", [
    { q: "Add homework", a: ["Open School and tap Add homework.", "Type it, like “Lab report Monday”, or use a screenshot from Google Classroom."], go: ["homework"] },
    { q: "Put photos on the kitchen board", a: ["Open Photos and tap Add photos.", "Keep the app open until it says they’re added.", "They show on the board’s screensaver."], go: ["photos"] },
    { q: "Crop a photo", a: ["Open Photos, tap the photo, then Crop."], go: ["photos"] }
  ]],
  ["Bills and budget", [
    { q: "Mark a bill paid", for: "parent", a: ["Open Bills (or Budget) and tap the circle beside the bill.", "You can also do it on the kitchen board."], go: ["bills"] },
    { q: "Send a bill in by email", for: "parent", a: ["Forward the bill to your family’s Gmail address with +add before the @.", "On the first line of your message, write Bill and its name, like “Bill Electric”.", "It’s added in about 10 minutes, and you get a reply with an Undo link.", "Appointments and flyers work too. Put the person’s name on the first line instead."] },
    { q: "Hide bill amounts on the kitchen board", for: "parent", a: ["On the board, open Settings and set Bill amounts on the board to Hide.", "Set a Settings PIN there too, so nobody else can change it back."] }
  ]],
  ["The kitchen board", [
    { q: "Add things by talking", a: ["Tap the microphone on the board.", "Say it: “Add milk and eggs to the shopping list”, or “Sam dentist Tuesday at 3”."] },
    { q: "Find a recipe on the web", a: ["On the board, open Recipes, then Search the web."] },
    { q: "Make the board fill the screen", a: ["On the board, open Settings and turn on Full screen in Chrome.", "Then tap a blank spot on the board."] }
  ]],
  ["Phones and fixing things", [
    { q: "Get notifications on my phone", a: ["Install the free ntfy app.", "Tap + in ntfy and paste your notification name. Whoever set up Lamplight has it.", "On Android, allow notifications for ntfy, set its battery to Unrestricted, and turn on Instant delivery."] },
    { q: "Put Lamplight on my home screen", a: ["Open your Lamplight link in Chrome on Android, or Safari on iPhone.", "Android: tap the three dots, then Add to Home screen.", "iPhone: tap Share, then Add to Home Screen."] },
    { q: "Something new isn’t showing up", a: ["Close Lamplight and open it twice.", "Or go to Settings and tap Get the newest version.", "On the kitchen board, close it and open it twice."] },
    { q: "It says “Connect this phone”", a: ["Paste your own Lamplight link into the box once.", "If you don’t have it, ask whoever set up Lamplight."] }
  ]]
];

/* The kitchen board's own short list. go: the id of the board button to press, or view:x for a tab. show: only when that button is on the board. */
const BOARD_TIPS = [
  { q: "Just say it", a: ["Tap 🎙 and talk. Try “Add milk and eggs to the shopping list”, “Dinner is tacos Friday”, “Set a timer for 10 minutes” or “What’s today?”", "For an event, like “Sam dentist Tuesday at 3”, check what it heard and tap Add."], go: "talk", b: "Try it" },
  { q: "Add an event, chore, meal or note", a: ["Tap + Add and choose what it is.", "Type it the way you’d say it, or tap the microphone."], go: "openAdd" },
  { q: "Change or delete something", a: ["Tap an event, then Edit or Delete. If it repeats, change it in Google Calendar.", "On a list, tap the ✎ beside the item."] },
  { q: "See the whole day at once", a: ["Tap Today (☀ on smaller screens) for everything happening today.", "For another day, open Month and tap that day."], go: "openGlance" },
  { q: "Cook from the board", a: ["Open Recipes and pick one. Tap + beside an ingredient to put it on the shopping list.", "Steps with a time have their own timer button.", "Tap Search the web to look for something new."], go: "view:recipes" },
  { q: "Set a timer", a: ["Tap Timers (⏱ on smaller screens). Pick a time or type the minutes.", "You can run more than one. Give each a name."], go: "openTimers" },
  { q: "Approve chore stars", show: "openStars", a: ["Tap ⭐ to see stars waiting for a parent’s OK."], go: "openStars" },
  { q: "Start the screensaver", a: ["Tap the clock. Tap the screen to come back.", "Add photos from the phone app: Photos, then Add photos."] },
  { q: "Keep bill amounts private", a: ["In Settings, set Bill amounts on the board to Hide.", "Set a Settings PIN too, so nobody can switch it back."], go: "openSetup" },
  { q: "Put Lamplight on the home screen", a: ["Lamplight can check this tablet or computer and show you the steps."], go: "openInstall", b: "Show me" },
  { q: "Fill the whole screen", a: ["In Settings, turn on Full screen in Chrome and tap Save.", "Then tap a blank spot on the board."], go: "openSetup" },
  { q: "Something looks old or stuck", a: ["Tap “Updated” at the bottom to check for changes.", "If that doesn’t help, close Lamplight and open it twice."] }
];
