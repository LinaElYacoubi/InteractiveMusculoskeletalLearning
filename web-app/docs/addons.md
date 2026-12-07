# Add-ons: exercise coach, Movement Bingo and showcase mode

Optional features that sit on top of the app without changing its modules. Everything is in
`public/src/addons/`; the only change to existing files is one line in `public/index.html`:

```html
<script type="module" src="./src/addons/addons.js"></script>
```

Remove that line to turn the add-ons off completely.

## How it connects

The add-on does not import the viewer, tracker, retargeter or lesson code. It reads what the
"What's moving" panel already shows (`#insightList .insight-item[data-joint]` and its `.insight-angle`
text), and for showcase mode it uses the app's own `#clipSelect` and `#playButton` controls. It
imports only `getLanguage` and `onLanguageChange` from `i18n/i18n.js` to follow the EN/FR choice.
If the panel's markup changes, the add-on stops silently rather than breaking the page.

## Exercise coach

A card at the top right of the model, shown wherever "What's moving" is shown (hidden during guided
lessons, which have their own feedback). For the two most recently moving elbows, knees, shoulders or
hips it shows:

- a repetition count (a rise of at least 30° from a low point, then a return of at least 30°);
- a gauge with the current angle, the best angle reached this session and a typical adult range;
- a Reset button, and × to hide the card (a "Coach" button brings it back; the choice is remembered).

It works the same for live camera movement and demonstrations, because the panel reads the rig.
Wrist, finger, thumb and trunk movements are not counted (no single comparable angle).

Typical ranges (`REFERENCE` in `coach-logic.js`): elbow flexion 150°, knee flexion 135°, shoulder
elevation 180°, hip flexion 120°, hip abduction 45°. These are AAOS average normal values as
tabulated in Norkin & White, *Measurement of Joint Motion: A Guide to Goniometry*. Like the lesson
content, they are **pending Kinesiology review**, and the card says so. Angles are the app's
landmark estimates, not clinical goniometry.

## Movement Bingo

The second tab of the same card. Each card holds nine movements the tracker can name (five or six
big-joint movements and three or four hand movements, e.g. "Shoulder abduction", "Knee flexion",
"Thumb opposition"), shuffled each time. When the visitor's movement appears in "What's moving",
its square is marked. A full row, column or diagonal shows **BINGO!**; a full card shows the time
and confetti (no confetti with reduced motion). Tapping a square shows a plain-language hint.
**New card** deals another one.

Only live camera movement counts (the app's mode badge is live), so demonstrations and showcase
mode cannot complete a card. Movement names and hints are in `bingo-logic.js`, in English and
French; a test checks that every square is a name the tracker can really report in both languages,
so renaming a movement in `movement-insight.js` will show up as a failing test.

## Showcase (attract) mode

For the capsule, open houses and tours. Turn it on with `?attract=1` in the address, or press
**Shift+A** (remembered on that computer; Shift+A again turns it off).

After 90 seconds with no input, it cycles through the demonstration clips (14 s each) and shows
"Showcase mode · touch the screen to explore". Any touch, click, key or scroll stops it. It never
runs during live tracking or a guided lesson, and **it never starts the camera**: the camera stays
opt-in, as designed.

## Tests

`tests/addons.test.mjs` checks angle parsing in both languages (against the real `insight.*`
strings), the reference ranges, repetition counting (including gaps while a joint is still),
showcase timing and its live/lesson guards, that the add-on loads after the app, and that it
contains no camera or tracking calls; and for bingo, that every square matches a real tracker
movement name in both languages, that cards have nine different movements with a mix of hand
movements, and that lines and full cards are detected once. Run all tests as before:

```powershell
.\runtime\node.exe --test tests/*.test.mjs
```
