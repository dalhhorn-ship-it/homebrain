/* @ds-bundle: {"format":4,"namespace":"Cockpit","components":[{"name":"Icon"},{"name":"Button"},{"name":"Kbd"},{"name":"StatusPill"},{"name":"KidAvatar"},{"name":"NavItem"},{"name":"ItemRow"},{"name":"EventCard"},{"name":"TextField"},{"name":"Segmented"},{"name":"CopilotPanel"},{"name":"TabBar"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(" ");
  }
  function omit(obj, keys) {
    var out = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) out[k] = obj[k];
    return out;
  }
  function assign(a, b) { for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) a[k] = b[k]; return a; }

  /* ---------- Icons: 24 grid, 1.75 stroke, round caps. p = path, c = circle, d = filled dot ---------- */
  var ICONS = {
    "today": [["p", "M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z"]],
    "pulse": [["p", "M3 12h4l3-7 4 14 3-7h4"]],
    "inbox": [["p", "M3 13h5l1.5 3h5l1.5-3h5"], ["p", "M5.6 5h12.8l2.6 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"]],
    "my-items": [["c", 12, 12, 8.5, "2.4 2.6"], ["c", 12, 12, 3, null]],
    "calendar": [["p", "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"], ["p", "M3 10h18M8 3v4M16 3v4"]],
    "family": [["c", 9, 8, 3.5], ["p", "M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"], ["c", 17, 9, 2.5], ["p", "M17.5 14.6c2.1.4 3.5 2 4 5"]],
    "school": [["p", "M4 5.5A1.5 1.5 0 0 1 5.5 4H20v14H5.5A1.5 1.5 0 0 0 4 19.5z"], ["p", "M4 19.5A1.5 1.5 0 0 0 5.5 21H20"]],
    "car": [["p", "M3.5 16v-4l2-5.5h13l2 5.5v4z"], ["p", "M6 16v2.5M18 16v2.5"], ["d", 7.5, 12.5, 1.2], ["d", 16.5, 12.5, 1.2]],
    "wallet": [["p", "M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"], ["p", "M3 10h18M16 15h2"]],
    "search": [["c", 11, 11, 6.5], ["p", "M20 20l-4.2-4.2"]],
    "compose": [["p", "M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"], ["p", "M17.5 3.5l3 3L12 15l-4 1 1-4z"]],
    "sparkle": [["p", "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"], ["p", "M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"]],
    "clock": [["c", 12, 12, 8.5], ["p", "M12 7.5V12l3 2"]],
    "pin": [["p", "M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"], ["c", 12, 10, 2.3]],
    "bell": [["p", "M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"], ["p", "M10 21h4"]],
    "settings": [["p", "M4 7h10M18 7h2M4 17h4M12 17h8"], ["c", 16, 7, 2], ["c", 10, 17, 2]],
    "link": [["p", "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"], ["p", "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"]],
    "copy": [["p", "M9 9h10v10H9z"], ["p", "M5 15V5h10"]],
    "send": [["p", "M4.5 12L20 4.5l-5 15.5-3-6.5z"], ["p", "M12 13.5l8-9"]],
    "plus": [["p", "M12 5v14M5 12h14"]],
    "x": [["p", "M6 6l12 12M18 6L6 18"]],
    "minus": [["p", "M6 12h12"]],
    "expand": [["p", "M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"]],
    "more": [["d", 6, 12, 1.4], ["d", 12, 12, 1.4], ["d", 18, 12, 1.4]],
    "chevron-down": [["p", "M6 9l6 6 6-6"]],
    "chevron-right": [["p", "M9 6l6 6-6 6"]],
    "chevron-left": [["p", "M15 6l-6 6 6 6"]],
    "arrow-up": [["p", "M12 19V5M6 11l6-6 6 6"]],
    "arrow-down": [["p", "M12 5v14M6 13l6 6 6-6"]],
    "sidebar": [["p", "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"], ["p", "M9 4v16"]],
    "star": [["f", "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"]],
    "status-clear": [["c", 12, 12, 8.5], ["p", "M8.5 12.2l2.4 2.4 4.6-4.8"]],
    "status-advisory": [["c", 12, 12, 8.5], ["p", "M12 11v5"], ["d", 12, 8, 1.2]],
    "status-caution": [["p", "M12 4l9 15.5H3z"], ["p", "M12 10v4"], ["d", 12, 16.8, 1.1]],
    "status-warning": [["p", "M8.3 3.5h7.4l4.8 4.8v7.4l-4.8 4.8H8.3l-4.8-4.8V8.3z"], ["p", "M12 8v5"], ["d", 12, 16, 1.2]],
    "status-idle": [["c", 12, 12, 8.5, "2.4 2.6"]]
  };

  function Icon(props) {
    var spec = ICONS[props.name] || ICONS["status-idle"];
    var size = props.size || 16;
    var kids = spec.map(function (s, i) {
      if (s[0] === "p") return h("path", { key: i, d: s[1] });
      if (s[0] === "f") return h("path", { key: i, d: s[1], fill: "currentColor", stroke: "none" });
      if (s[0] === "d") return h("circle", { key: i, cx: s[1], cy: s[2], r: s[3], fill: "currentColor", stroke: "none" });
      return h("circle", { key: i, cx: s[1], cy: s[2], r: s[3], strokeDasharray: s[4] || undefined });
    });
    if (props.title) kids.unshift(h("title", { key: "t" }, props.title));
    return h("svg", {
      className: cx("cp-icon", props.className),
      width: size, height: size, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", strokeWidth: props.strokeWidth || 1.75,
      strokeLinecap: "round", strokeLinejoin: "round",
      role: props.title ? "img" : undefined,
      "aria-hidden": props.title ? undefined : "true",
      style: props.style
    }, kids);
  }

  function Kbd(props) {
    return h("kbd", { className: cx("cp-kbd", props.className) }, props.children);
  }

  function Button(props) {
    var variant = props.variant || "secondary";
    var size = props.size || "md";
    var rest = omit(props, ["variant", "size", "icon", "iconOnly", "round", "kbd", "className", "children", "trailingIcon"]);
    var iconSize = size === "touch" ? 20 : 16;
    return h("button", assign({ type: "button" }, assign(rest, {
      className: cx("cp-btn", "cp-btn--" + variant, "cp-btn--" + size, props.iconOnly && "cp-btn--icon", props.round && "cp-btn--round", props.className)
    })),
      props.icon ? h(Icon, { name: props.icon, size: iconSize }) : null,
      props.iconOnly ? null : (props.children != null ? h("span", { className: "cp-btn__label" }, props.children) : null),
      props.trailingIcon ? h(Icon, { name: props.trailingIcon, size: iconSize }) : null,
      props.kbd ? h(Kbd, null, props.kbd) : null
    );
  }

  var LEVEL_WORD = { clear: "Clear", advisory: "Advisory", caution: "Caution", warning: "Warning", idle: "Not started" };

  function StatusPill(props) {
    var level = props.level || "idle";
    var label = props.children != null ? props.children : LEVEL_WORD[level];
    if (props.compact) {
      return h("span", { className: cx("cp-glyph", "cp-glyph--" + level, props.className), role: "img", "aria-label": LEVEL_WORD[level] + (props.children ? ": " + props.children : ""), title: LEVEL_WORD[level] },
        h(Icon, { name: "status-" + level, size: props.size || 16 }));
    }
    return h("span", { className: cx("cp-pill", "cp-pill--" + level, props.className) },
      h(Icon, { name: "status-" + level, size: 14 }),
      h("span", null, label));
  }

  function initialsOf(name) {
    if (!name) return "?";
    var parts = String(name).trim().split(/\s+/);
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  }

  function KidAvatar(props) {
    var kid = props.kid || 1;
    var size = props.size || "md";
    var disc = h("span", {
      className: cx("cp-kid__disc", "cp-kid__disc--" + size),
      style: { background: "var(--kid-" + kid + ")" },
      "aria-hidden": props.showName ? "true" : undefined
    }, size === "xs" ? initialsOf(props.name).charAt(0) : (props.initials || initialsOf(props.name)));
    return h("span", {
      className: cx("cp-kid", props.className),
      role: props.showName ? undefined : "img",
      "aria-label": props.showName ? undefined : props.name,
      title: props.showName ? undefined : props.name
    }, disc, props.showName ? h("span", { className: "cp-kid__name" }, props.name) : null);
  }

  function KidStack(props) {
    var list = props.kids || [];
    return h("span", { className: "cp-kids" }, list.map(function (k, i) {
      return h(KidAvatar, { key: i, kid: k.kid, name: k.name, size: props.size || "sm" });
    }));
  }

  function NavItem(props) {
    var rest = omit(props, ["icon", "label", "count", "active", "leading", "className", "alert"]);
    return h(props.href ? "a" : "button", assign(props.href ? {} : { type: "button" }, assign(rest, {
      className: cx("cp-nav", props.className),
      "aria-current": props.active ? "page" : undefined
    })),
      props.leading ? props.leading : (props.icon ? h(Icon, { name: props.icon, size: 16 }) : null),
      h("span", { className: "cp-nav__label" }, props.label),
      props.count != null ? h("span", { className: cx("cp-nav__count", props.alert && "cp-nav__count--alert") }, props.count) : null
    );
  }

  function ItemRow(props) {
    var level = props.level || "idle";
    var dueTone = props.dueTone ? "cp-row__due--" + props.dueTone : null;
    var common = {
      className: cx("cp-row", props.stacked && "cp-row--stacked", props.className),
      tabIndex: 0, role: "button",
      "aria-pressed": props.selected ? "true" : undefined,
      onClick: props.onClick
    };
    if (props.stacked) {
      return h("div", common,
        h(StatusPill, { level: level, compact: true, size: 18 }),
        h("span", { className: "cp-row__main" },
          h("span", { className: "cp-row__title" }, props.title),
          h("span", { className: "cp-row__sub" },
            h("span", { className: "cp-row__key" }, props.id),
            props.meta ? h("span", null, props.meta) : null,
            props.due ? h("span", { className: cx("cp-row__due", dueTone) }, props.due) : null)),
        props.kids ? h(KidStack, { kids: props.kids, size: "md" }) : null);
    }
    return h("div", common,
      h(StatusPill, { level: level, compact: true }),
      h("span", { className: "cp-row__key" }, props.id),
      h("span", { className: "cp-row__title" }, props.title),
      props.meta ? h("span", { className: "cp-row__meta" }, props.meta) : null,
      props.kids ? h(KidStack, { kids: props.kids }) : null,
      props.due ? h("span", { className: cx("cp-row__due", dueTone) }, props.due) : null);
  }

  function EventCard(props) {
    return h("article", { className: cx("cp-event", props.now && "cp-event--now", props.className) },
      h("div", { className: "cp-event__time" },
        h("span", null, props.start),
        props.end ? h("span", { className: "cp-event__end" }, props.end) : null),
      h("div", { className: "cp-event__body" },
        h("div", { className: "cp-event__head" },
          h("span", { className: "cp-event__title" }, props.title),
          props.now ? h("span", { className: "cp-event__now" }, "Now") : null,
          props.level && props.level !== "clear" ? h(StatusPill, { level: props.level }, props.levelLabel) : null),
        h("div", { className: "cp-event__meta" },
          props.kid ? h(KidAvatar, { kid: props.kid, name: props.kidName, size: "xs", showName: true }) : null,
          props.place ? h("span", null, h(Icon, { name: "pin", size: 14 }), props.place) : null,
          props.driver ? h("span", null, h(Icon, { name: "car", size: 14 }), props.driver) : null)));
  }

  function TextField(props) {
    var id = props.id || "cp-field";
    var describedBy = (props.error || props.hint) ? id + "-msg" : undefined;
    var rest = omit(props, ["label", "hint", "error", "className", "id"]);
    return h("div", { className: cx("cp-field", props.error && "cp-field--error", props.className) },
      props.label ? h("label", { className: "cp-field__label", htmlFor: id }, props.label) : null,
      h("input", assign(rest, { id: id, className: "cp-input", "aria-invalid": props.error ? "true" : undefined, "aria-describedby": describedBy })),
      props.error
        ? h("p", { id: describedBy, className: "cp-field__msg cp-field__msg--error" }, h(Icon, { name: "status-warning", size: 14 }), props.error)
        : (props.hint ? h("p", { id: describedBy, className: "cp-field__msg" }, props.hint) : null));
  }

  function Segmented(props) {
    var options = props.options || [];
    var first = options.length ? (options[0].value != null ? options[0].value : options[0]) : null;
    var st = React.useState(props.defaultValue != null ? props.defaultValue : first);
    var value = props.value != null ? props.value : st[0];
    return h("div", { className: cx("cp-seg", props.className), role: "group", "aria-label": props.label },
      options.map(function (o) {
        var v = o.value != null ? o.value : o;
        var l = o.label != null ? o.label : o;
        return h("button", {
          key: v, type: "button", className: "cp-seg__opt", "aria-pressed": v === value ? "true" : "false",
          onClick: function () { st[1](v); if (props.onChange) props.onChange(v); }
        }, l);
      }));
  }

  function CopilotPanel(props) {
    var messages = props.messages || [];
    var s = props.suggestion;
    return h("aside", { className: cx("cp-copilot", props.className), "aria-label": "Copilot" },
      h("header", { className: "cp-copilot__head" },
        h("span", { className: "cp-orb" }, h(Icon, { name: "sparkle", size: 12, strokeWidth: 2 })),
        h("span", { className: "cp-copilot__title" }, props.title || "Copilot"),
        props.context ? h("span", { className: "cp-chip" }, props.context) : null,
        h("span", { className: "cp-copilot__actions" },
          h(Button, { variant: "ghost", size: "sm", icon: "minus", iconOnly: true, "aria-label": "Minimize Copilot" }),
          h(Button, { variant: "ghost", size: "sm", icon: "expand", iconOnly: true, "aria-label": "Expand Copilot" }),
          h(Button, { variant: "ghost", size: "sm", icon: "x", iconOnly: true, "aria-label": "Close Copilot", onClick: props.onClose }))),
      h("div", { className: "cp-copilot__body" },
        messages.map(function (m, i) {
          return h("div", { key: i, className: cx("cp-msg", "cp-msg--" + (m.from === "you" ? "you" : "copilot")) }, m.text);
        }),
        s ? h("div", { className: "cp-suggest" },
          h("span", { className: "cp-suggest__label" }, h(Icon, { name: "sparkle", size: 12 }), s.label || "Suggested"),
          h("span", { className: "cp-suggest__title" }, s.title),
          s.body ? h("span", { className: "cp-suggest__body" }, s.body) : null,
          s.actions ? h("span", { className: "cp-suggest__actions" }, s.actions.map(function (a, i) {
            return h(Button, { key: i, variant: i === 0 ? "primary" : "secondary", size: "sm", icon: a.icon }, a.label);
          })) : null) : null),
      h("div", { className: "cp-composer" },
        h("textarea", { rows: 1, placeholder: props.placeholder || "Ask Copilot about your family…", "aria-label": "Message Copilot" }),
        h(Button, { variant: "primary", size: "sm", icon: "arrow-up", iconOnly: true, round: true, "aria-label": "Send" })),
      h("p", { className: "cp-copilot__foot" }, props.footnote || "Copilot drafts. You decide what gets sent."));
  }

  function TabBar(props) {
    var items = props.items || [];
    return h("nav", { className: cx("cp-tabbar", props.className), "aria-label": props.label || "Main" },
      items.map(function (t, i) {
        var active = props.active != null ? props.active === (t.id || t.label) : i === 0;
        return h("button", { key: i, type: "button", className: "cp-tab", "aria-current": active ? "page" : undefined },
          h("span", { className: "cp-tab__icon" }, h(Icon, { name: t.icon, size: 22 })),
          h("span", null, t.label),
          t.badge ? h("span", { className: "cp-tab__badge", "aria-label": t.badge + " new" }, t.badge) : null);
      }));
  }

  var api = {
    Icon: Icon, Button: Button, Kbd: Kbd, StatusPill: StatusPill, KidAvatar: KidAvatar, KidStack: KidStack,
    NavItem: NavItem, ItemRow: ItemRow, EventCard: EventCard, TextField: TextField, Segmented: Segmented,
    CopilotPanel: CopilotPanel, TabBar: TabBar, iconNames: Object.keys(ICONS)
  };
  window.Cockpit = window.Cockpit || {};
  assign(window.Cockpit, api);
})();
