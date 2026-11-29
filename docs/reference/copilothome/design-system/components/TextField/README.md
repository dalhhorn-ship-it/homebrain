# TextField

A labelled single-line input. Label above, hint or error below, linked with `aria-describedby`.

Props: `id` (required for the label), `label`, `hint`, `error`, plus any input attribute (`placeholder`, `type`, `inputMode`, `value`).

- Labels are nouns ("Pickup person"), placeholders show an example ("e.g. Grandma Ruth"), never the label again.
- Errors say what to fix: "Enter an amount in euros, like 12.50."
- Inside `.cp-touch` the input grows to 44px and 17px text, which also stops iOS zooming on focus.
