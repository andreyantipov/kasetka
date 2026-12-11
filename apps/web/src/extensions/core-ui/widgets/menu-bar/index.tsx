import { useBoundProp } from "@json-render/react";
import { button, Hint, Logo, widget } from "@kasetka/sdk";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { useEffect, useRef } from "react";
import { css } from "styled-system/css";
import { z } from "zod";
import { shelfList } from "../props";

const fade = "linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent)";

export const MenuBar = widget(
  {
    props: z.object({
      shelves: shelfList,
      value: z.string().nullable(),
      label: z.string(),
      prevButton: button.nullable(),
      nextButton: button.nullable(),
      /** Highlights the logo while the menu is open (bind to /nav/overlay). */
      menuOpen: z.boolean().nullable(),
    }),
    slots: ["default"],
    events: ["menu"],
    description:
      "Thin translucent strip across the top: the logo (opens the menu, emits `menu`), the shelves as menu titles (the open one highlighted, scrolling when they do not fit), and its children (status items like Battery, Clock) on the right. Bind `value` with $bindState to /focus/shelf.",
  },
  ({ props, children, bindings, emit }) => {
    const [value, setValue] = useBoundProp(props.value, bindings?.value);
    const list = useRef<HTMLDivElement>(null);
    // Keep the open shelf visible when there are more shelves than fit.
    useEffect(() => {
      list.current?.querySelector<HTMLElement>(`[data-shelf="${CSS.escape(value ?? "")}"]`)?.scrollIntoView({ inline: "nearest", block: "nearest" });
    }, [value, props.shelves]);
    return (
      <div
        className={css({ position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, display: "flex", alignItems: "center", gap: "1", height: "30px", paddingInline: "1.5", fontSize: "xs", whiteSpace: "nowrap" })}
        style={{
          background: "var(--k-bar)",
          color: "var(--k-bar-fg)",
          backdropFilter: "blur(18px) saturate(1.6)",
          WebkitBackdropFilter: "blur(18px) saturate(1.6)",
          boxShadow: "0 1px 0 var(--k-bar-edge)",
        }}
      >
        <button
          type="button"
          aria-label="Menu"
          onClick={() => emit("menu")}
          className={css({ display: "grid", placeItems: "center", height: "24px", paddingInline: "2", border: "none", outline: "none", borderRadius: "sm", color: "inherit", cursor: "pointer", flex: "none" })}
          style={{ background: props.menuOpen ? "var(--k-highlight)" : "transparent" }}
        >
          <Logo size={14} />
        </button>
        {props.prevButton && <Hint button={props.prevButton} />}
        <div ref={list} className={css({ minWidth: 0, flex: "0 1 auto", overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } })} style={{ maskImage: fade, WebkitMaskImage: fade }}>
          <Tabs value={value ?? undefined} onValueChange={(v: unknown) => setValue(String(v))}>
            <TabsList aria-label={props.label} className={css({ display: "flex", alignItems: "center", paddingInline: "2" })}>
              {props.shelves.map((shelf) => (
                <TabsTab
                  key={shelf.id}
                  value={shelf.id}
                  data-shelf={shelf.id}
                  className={css({
                    fontSize: "xs",
                    fontFamily: "body",
                    color: "inherit",
                    background: "transparent",
                    border: "none",
                    outline: "none", // focus is driven by the gamepad, not by DOM focus
                    borderRadius: "sm",
                    paddingInline: "2",
                    paddingBlock: "1",
                    cursor: "pointer",
                    flex: "none",
                    transition: "background 120ms",
                  })}
                  style={shelf.id === value ? { background: "var(--k-highlight)", fontWeight: 700 } : undefined}
                >
                  {shelf.title}
                </TabsTab>
              ))}
            </TabsList>
          </Tabs>
        </div>
        {props.nextButton && <Hint button={props.nextButton} />}
        <div className={css({ marginLeft: "auto", display: "flex", alignItems: "center", gap: "3", paddingInline: "1.5", flex: "none" })}>{children}</div>
      </div>
    );
  },
);
