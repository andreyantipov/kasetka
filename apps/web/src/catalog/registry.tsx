import { defineRegistry, useBoundProp } from "@json-render/react";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { useEffect } from "react";
import { css } from "styled-system/css";
import { onPress } from "../input/pad";
import { actions } from "../state/store";
import { catalog } from "./catalog";
import { Carousel } from "./Carousel";

const justify = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" } as const;
const align = { start: "flex-start", center: "center", end: "flex-end" } as const;
const fontSize = { sm: "sm", md: "md", lg: "xl", xl: "3xl" } as const;

export const { registry, handlers } = defineRegistry(catalog, {
  components: {
    Screen: ({ props, children, emit }) => {
      // Every gamepad press becomes an event on the root; the spec decides what each one does.
      useEffect(() => onPress((button) => emit(button)), [emit]);
      return (
        <div
          className={css({ display: "flex", height: "100vh", width: "100vw", background: "bg", color: "fg", fontFamily: "body" })}
          style={{
            flexDirection: props.direction ?? "column",
            gap: props.gap ?? undefined,
            padding: props.padding ?? undefined,
          }}
        >
          {children}
        </div>
      );
    },

    Row: ({ props, children }) => (
      <div
        className={css({ display: "flex", alignItems: "center" })}
        style={{
          justifyContent: justify[props.justify ?? "start"],
          alignItems: align[props.align ?? "center"],
          gap: props.gap ?? undefined,
          flexGrow: props.grow ? 1 : undefined,
          minHeight: 0,
        }}
      >
        {children}
      </div>
    ),

    Text: ({ props }) => (
      <div
        className={css({ fontWeight: "semibold", letterSpacing: "0.01em" })}
        style={{
          fontSize: `var(--font-sizes-${fontSize[props.size ?? "md"]})`,
          color: `var(--k-${props.tone ?? "fg"})`,
          textAlign: props.align ?? "start",
          width: "100%",
        }}
      >
        {props.text}
      </div>
    ),

    ShelfTabs: ({ props, bindings }) => {
      const [value, setValue] = useBoundProp(props.value, bindings?.value);
      return (
        <Tabs value={value ?? undefined} onValueChange={(v: unknown) => setValue(String(v))}>
          <TabsList
            aria-label={props.label}
            className={css({ display: "flex", gap: "2", justifyContent: "center", width: "100%" })}
          >
            {props.shelves.map((shelf) => (
              <TabsTab
                key={shelf.id}
                value={shelf.id}
                className={css({
                  paddingInline: "3",
                  paddingBlock: "1",
                  borderRadius: "full",
                  fontSize: "sm",
                  color: "muted",
                  background: "transparent",
                  border: "none",
                  "&[data-selected]": { color: "bg", background: "fg" },
                })}
              >
                {shelf.title}
              </TabsTab>
            ))}
          </TabsList>
        </Tabs>
      );
    },

    Carousel: ({ props, emit }) => <Carousel {...props} onActivate={() => emit("activate")} />,

    HintBar: ({ props }) => (
      <div className={css({ display: "flex", gap: "4", fontSize: "sm", color: "muted" })}>
        {props.hints.map((hint) => (
          <span key={hint.button} className={css({ display: "inline-flex", alignItems: "center", gap: "1.5" })}>
            <kbd
              className={css({
                display: "inline-grid",
                placeItems: "center",
                minWidth: "5",
                height: "5",
                paddingInline: "1",
                borderRadius: "full",
                background: "surface",
                color: "fg",
                fontSize: "xs",
                fontFamily: "body",
                textTransform: "uppercase",
              })}
            >
              {hint.button}
            </kbd>
            {hint.label}
          </span>
        ))}
      </div>
    ),
  },
  actions,
});
