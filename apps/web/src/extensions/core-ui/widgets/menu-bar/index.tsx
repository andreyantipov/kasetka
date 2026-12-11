import { useBoundProp } from "@json-render/react";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { css } from "styled-system/css";
import { z } from "zod";
import { Hint } from "../../../../shared/ui/Pill";
import { button, shelfList, widget } from "../../../../shared/ui/widget";

export const MenuBar = widget(
  {
    props: z.object({
      brand: z.string().nullable(),
      shelves: shelfList,
      value: z.string().nullable(),
      label: z.string(),
      prevButton: button.nullable(),
      nextButton: button.nullable(),
    }),
    slots: ["default"],
    description:
      "Thin translucent strip across the top: brand, then shelves as menu titles (the open one highlighted), and its children (status items like Battery, Clock) on the right. Bind `value` with $bindState to the selected shelf id.",
  },
  ({ props, children, bindings }) => {
    const [value, setValue] = useBoundProp(props.value, bindings?.value);
    return (
      <div
        className={css({
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          gap: "1",
          height: "30px",
          paddingInline: "2.5",
          fontSize: "xs",
          whiteSpace: "nowrap",
        })}
        style={{
          background: "var(--k-bar)",
          color: "var(--k-bar-fg)",
          backdropFilter: "blur(18px) saturate(1.6)",
          WebkitBackdropFilter: "blur(18px) saturate(1.6)",
          boxShadow: "0 1px 0 var(--k-bar-edge)",
        }}
      >
        {props.brand && <span className={css({ fontWeight: "bold", paddingInline: "2" })}>{props.brand}</span>}
        <Tabs value={value ?? undefined} onValueChange={(v: unknown) => setValue(String(v))}>
          <TabsList aria-label={props.label} className={css({ display: "flex", alignItems: "center" })}>
            {props.prevButton && <Hint button={props.prevButton} />}
            {props.shelves.map((shelf) => (
              <TabsTab
                key={shelf.id}
                value={shelf.id}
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
                  transition: "background 120ms",
                })}
                style={shelf.id === value ? { background: "var(--k-highlight)", fontWeight: 700 } : undefined}
              >
                {shelf.title}
              </TabsTab>
            ))}
            {props.nextButton && <Hint button={props.nextButton} />}
          </TabsList>
        </Tabs>
        <div className={css({ marginLeft: "auto", display: "flex", alignItems: "center", gap: "3", paddingInline: "1.5" })}>{children}</div>
      </div>
    );
  },
);
