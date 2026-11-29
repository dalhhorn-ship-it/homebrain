# Button

One action. `primary` is the single most important action on a screen or in a panel (Send to Sam, Sign form); everything else is `secondary`, toolbar actions are `ghost`, destructive ones are `danger`.

Props: `variant` (`primary` | `secondary` | `ghost` | `danger`), `size` (`sm` 28px toolbars, `md` 32px desktop default, `touch` 44px), `icon`, `trailingIcon`, `iconOnly` (needs `aria-label`), `round` (icon-only buttons in the detail toolbar and Copilot send), `kbd` (shortcut hint shown on desktop only).

- One primary per view. Copilot's suggestion card counts as its own view.
- Labels are verbs that say what happens: "Send to Sam", "Mark packed", "Pay € 42.00". Never "OK" or "Submit".
- Inside `.cp-touch`, `md` and `sm` grow to `control-touch`. Hide `kbd` hints on touch.
- Focus shows `focus-ring`; disabled drops to 45% opacity and is never the only way to say why something can't be done.
