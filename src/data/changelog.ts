// every release, newest first. Add a new one at the top when shipping
export type Kind = 'new' | 'better' | 'fix'
export type Area = 'Home' | 'Food' | 'Train' | 'Report' | 'Coach' | 'Health' | 'Intro' | 'Settings' | 'App'

export interface Release {
  version: string
  date: string
  title: string
  items: { kind: Kind; area: Area; text: string }[]
}

export const CHANGELOG: Release[] = [
  {
    version: '1.9',
    date: '2026-12-12',
    title: 'Health syncs itself and reminders go live',
    items: [
      { kind: 'new', area: 'Health', text: 'The Health Shortcut can send your numbers straight to FitApp, so they show up when you open the app. Set it up once in Settings' },
      { kind: 'new', area: 'Settings', text: 'Reminders now come from the FitApp server and skip anything you’ve already logged' },
      { kind: 'new', area: 'Settings', text: 'This updates page, with every change since day one' },
      { kind: 'better', area: 'Home', text: 'Import from Apple Health in the check-in grabs synced numbers first' },
      { kind: 'better', area: 'App', text: 'The back button stays at the top while you scroll Settings and other pages' },
      { kind: 'fix', area: 'App', text: 'Tapping Home in the tab bar now leaves Settings' },
      { kind: 'fix', area: 'Home', text: 'The check-in no longer overlaps the protein card' },
      { kind: 'fix', area: 'Health', text: 'Sync no longer asks to paste. It tells you if the shortcut hasn’t sent anything yet' },
    ],
  },
  {
    version: '1.8',
    date: '2026-12-12',
    title: 'Promise, plan build and check-in redesign',
    items: [
      { kind: 'better', area: 'Intro', text: 'Your promise is a card you sign by holding a button. Each promise gets a check, your name writes itself and confetti fires' },
      { kind: 'better', area: 'Intro', text: 'Building your plan shows a ticked ring and tiles that work out each number live' },
      { kind: 'better', area: 'Home', text: 'Daily check-in asks one question at a time: a sleep slider, battery levels for energy and a face for mood' },
      { kind: 'fix', area: 'Intro', text: 'Plan ring ticks now light up on the same side as the progress' },
      { kind: 'fix', area: 'Home', text: 'No more orange box around the sleep slider' },
    ],
  },
  {
    version: '1.7',
    date: '2026-12-11',
    title: 'Connections',
    items: [
      { kind: 'new', area: 'Settings', text: 'Reminders through Apple Calendar so they ring on iPhone and Apple Watch' },
      { kind: 'new', area: 'Food', text: 'Connect Gmail and takeout receipts turn into logged meals with one tap' },
      { kind: 'new', area: 'Coach', text: 'With Google Calendar connected the coach plans around your day' },
      { kind: 'new', area: 'Settings', text: 'A Connections section for everything linked to the app' },
    ],
  },
  {
    version: '1.6',
    date: '2026-12-10',
    title: 'New Report and Train, smarter coach',
    items: [
      { kind: 'new', area: 'Coach', text: 'The coach looks up your history and can edit your routines' },
      { kind: 'new', area: 'Health', text: 'Apple Health import through a Shortcut, including Apple Watch data' },
      { kind: 'new', area: 'Report', text: 'Report in four views with a day calendar, medal trophies, sleep and mood' },
      { kind: 'new', area: 'Train', text: 'A new Train tab' },
      { kind: 'new', area: 'Settings', text: 'See your version and check for updates' },
      { kind: 'better', area: 'Train', text: 'Routines fit your experience, workout length and sore spots' },
      { kind: 'better', area: 'App', text: 'Pages slide in, the hologram is faster and reward sounds are gone' },
    ],
  },
  {
    version: '1.5',
    date: '2026-12-10',
    title: 'Daily check-in and streak freeze',
    items: [
      { kind: 'new', area: 'Home', text: 'Daily check-in for sleep, energy, mood and steps' },
      { kind: 'new', area: 'Report', text: 'Sleep and step insights, and a logging heatmap' },
      { kind: 'new', area: 'Home', text: 'Streak freeze so one missed day doesn’t reset you' },
      { kind: 'new', area: 'Food', text: 'Favourite foods' },
      { kind: 'new', area: 'Train', text: 'Countdown timer for timed sets like planks' },
      { kind: 'better', area: 'Home', text: 'Steps count toward your daily burn' },
      { kind: 'better', area: 'Intro', text: 'Obstacles, workout days and hold to commit' },
    ],
  },
  {
    version: '1.4',
    date: '2026-12-10',
    title: 'Workout complete and faster food logging',
    items: [
      { kind: 'new', area: 'Train', text: 'Workout complete screen where the ring draws, turns green and checks off' },
      { kind: 'new', area: 'Train', text: 'Progress chart per exercise, warm-up sets and plate math' },
      { kind: 'new', area: 'Food', text: 'Scan or snap a photo on every meal, and add recent foods in one tap' },
      { kind: 'new', area: 'Food', text: 'Serving picker, meal menus and a photo of the label when a barcode isn’t found' },
      { kind: 'new', area: 'Report', text: 'Insights from your data, milestones with dates and sets per muscle' },
      { kind: 'new', area: 'Home', text: 'Daily to-do list and share cards' },
    ],
  },
  {
    version: '1.3',
    date: '2026-12-10',
    title: 'Saved meals, fasting and trophies',
    items: [
      { kind: 'new', area: 'Food', text: 'Saved meals and a fasting timer' },
      { kind: 'new', area: 'Food', text: 'Water by size, typed or described, or scan the bottle' },
      { kind: 'new', area: 'Coach', text: 'The coach plans reminders around your schedule' },
      { kind: 'new', area: 'Report', text: 'Trophy shelf' },
      { kind: 'new', area: 'App', text: 'Checks for a new version every time you open the app' },
      { kind: 'better', area: 'Food', text: 'Targets come from your measured burn, plus a working date picker and calmer weekly chart' },
      { kind: 'better', area: 'Home', text: 'New weight card' },
      { kind: 'fix', area: 'Home', text: 'Home no longer crashes' },
      { kind: 'fix', area: 'Report', text: 'Weigh-in line no longer cut off' },
    ],
  },
  {
    version: '1.2',
    date: '2026-12-09',
    title: 'Coach, scanner and rewards',
    items: [
      { kind: 'new', area: 'Coach', text: 'AI coach with saved chats, streaming replies and photo attachments' },
      { kind: 'new', area: 'Food', text: 'Log food by photo, voice or barcode' },
      { kind: 'new', area: 'Food', text: 'Copy yesterday’s meals' },
      { kind: 'new', area: 'Home', text: 'Logging streak, weekly check-in and a badge on the app icon until you log' },
      { kind: 'new', area: 'Train', text: 'Suggested weight and reps from your last workout' },
      { kind: 'new', area: 'Train', text: '50 more exercises with images, form videos and a new best badge' },
      { kind: 'new', area: 'App', text: 'Confetti and haptics for sets, bests and finished workouts' },
      { kind: 'new', area: 'Settings', text: 'Weekly backups on the phone you can keep, restore or delete' },
      { kind: 'new', area: 'Intro', text: 'Particle intro, 3D wheel pickers and a plan that shows the real math' },
      { kind: 'new', area: 'App', text: 'New app icon and splash screens' },
      { kind: 'fix', area: 'Intro', text: 'Age box no longer clips' },
      { kind: 'fix', area: 'Report', text: 'Report fits small screens' },
    ],
  },
  {
    version: '1.0',
    date: '2026-12-07',
    title: 'FitApp is born',
    items: [
      { kind: 'new', area: 'App', text: 'Today, Train, Progress and Settings' },
      { kind: 'new', area: 'Intro', text: 'Onboarding that builds your plan' },
      { kind: 'new', area: 'Food', text: 'Calorie tracking' },
      { kind: 'better', area: 'App', text: 'Glow design with body figures and springy motion' },
    ],
  },
]

export const LATEST = CHANGELOG[0]
