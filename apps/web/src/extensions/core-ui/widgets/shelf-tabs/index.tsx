import { useBoundProp } from "@json-render/react";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { css } from "styled-system/css";
import { z } from "zod";
import { Badge } from "../../../../shared/ui/Pill";
import { button, shelfList, widget } from "../../../../shared/ui/widget";

export const ShelfTabs = widget(
  {
    props: z.object({
      shelves: shelfList,
      value: z.string().nullable(),
      label: z.string(),
      prevButton: button.nullable(),
      nextButton: button.nullable(),
      uppercase: z.boolean().nullable(),
    }),
    description:
      "Tabs for switching shelves (systems), between badges for the buttons that switch them. Bind `value` with $bindState to the selected shelf id.",
  },
  ({ props, bindings }) => {
    const [value, setValue] = useBoundProp(props.value, bindings?.value);
    return (
      <div className={css({ display: "flex", alignItems: "center", gap: "3" })}>
        {props.prevButton && <Badge button={props.prevButton} tone="dark" />}
        <Tabs value={value ?? undefined} onValueChange={(v: unknown) => setValue(String(v))}>
          <TabsList aria-label={props.label} className={css({ display: "flex", gap: "3.5" })}>
            {props.shelves.map((shelf) => (
              <TabsTab
                key={shelf.id}
                value={shelf.id}
                className={css({
                  fontSize: "sm",
                  fontFamily: "body",
                  letterSpacing: "0.04em",
                  color: "muted",
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  padding: "0",
                  cursor: "pointer",
                  "&[data-selected]": { color: "fg", fontWeight: "bold" },
                })}
                style={{ textTransform: props.uppercase ? "uppercase" : undefined }}
              >
                {shelf.title}
              </TabsTab>
            ))}
          </TabsList>
        </Tabs>
        {props.nextButton && <Badge button={props.nextButton} tone="dark" />}
      </div>
    );
  },
);
