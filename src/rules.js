// What each finding means and how to put it right. "error" makes the command fail; "warning" does not.
export const RULES = {
  'no-viewport': { level: 'error', title: 'No viewport tag, so phones show a tiny desktop page', fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the head.' },
  'zoom-blocked': { level: 'warning', title: 'Visitors cannot pinch to zoom', fix: 'Remove user-scalable=no and maximum-scale from the viewport tag.' },
  'sideways-scroll': { level: 'error', title: 'The page scrolls sideways', fix: 'Give the element max-width: 100%, let its row wrap, or let it scroll inside its own box.' },
  'cut-off': { level: 'error', title: 'A control is cut off at the edge and cannot be reached', fix: 'Let the row wrap or shrink. overflow-x: hidden on the page only hides the problem.' },
  covered: { level: 'error', title: 'A control stays covered by a fixed bar', fix: 'Leave room for the bar, for example padding at the bottom of the page equal to its height. An open menu can go above the bar instead, with a higher z-index.' },
  unreachable: { level: 'error', title: 'A control is outside the screen and cannot be scrolled to', fix: 'Give the menu or dialog max-height: 100dvh and overflow-y: auto, so that it scrolls inside itself.' },
  'text-overlap': { level: 'error', title: 'Two texts are printed over each other', fix: 'Let the text wrap, or remove the fixed width or height around it.' },
  'input-zoom': { level: 'error', title: 'iPhones zoom in when this field is tapped', fix: 'Give the field a font size of at least 16px.' },
  'tap-tiny': { level: 'error', title: 'A control is too small to tap, or small and too close to another', fix: 'Make it at least 44 × 44 with padding or min-width and min-height.' },
  'tap-small': { level: 'warning', title: 'A control is smaller than a comfortable tap (44 × 44)', fix: 'Make it at least 44 × 44 with padding or min-width and min-height.' },
  'home-bar': { level: 'warning', title: 'A control sits under the iPhone home bar', fix: 'Add padding-bottom: env(safe-area-inset-bottom) to the fixed bar.' },
  'small-text': { level: 'warning', title: 'Text is too small to read (under 12px)', fix: 'Use at least 12px, and 16px for body text.' },
  'low-contrast': { level: 'warning', title: 'Text is hard to read on its background', fix: 'Make the text darker or the background lighter (the other way round on a dark page), until the contrast is 4.5:1, or 3:1 for large text.' },
  'no-name': { level: 'warning', title: 'A control has no name, so a screen reader cannot say what it does', fix: 'Give a button or link words or an aria-label, and give a field a label. A label hidden with display: none on phones does not count.' },
};
