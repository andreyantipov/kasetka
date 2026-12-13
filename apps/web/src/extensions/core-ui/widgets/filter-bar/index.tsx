import { useBoundProp } from "@json-render/react";
import { useCallback, useRef } from "react";
import { pop, shake, useCue } from "../../../../shared/feedback-hooks";
import { Chip, CHIP_ROW, Icon, widget } from "@kasetka/sdk";
import { z } from "zod";

/** Platform filter of the open shelf: All · Android · GB · …, shown only when the shelf mixes platforms. */
export const FilterBar = widget(
  {
    props: z.object({
      filters: z.array(z.object({ id: z.string(), title: z.string(), count: z.number() })),
      value: z.string().nullable(),
      /** The open shelf's search (bind to /library/current/query); shown in the Search chip. */
      query: z.string().nullable().optional(),
      /** The Search chip has the gamepad's focus (bind to /focus/search). */
      searchFocused: z.boolean().nullable().optional(),
    }),
    events: ["search"],
    description:
      "Row under the bar: a Search chip (emits `search`; shows `query`, bound to /library/current/query), then the shelf's filter chips (bind `filters` to /library/current/filters and `value` with $bindState to /focus/filter) when it has two or more. Tapping a chip filters.",
  },
  ({ props, bindings, emit }) => {
    const [value, setValue] = useBoundProp(props.value, bindings?.value);
    const row = useRef<HTMLDivElement>(null);
    useCue(
      useCallback((c) => {
        if (c.cue === "filter") {
          const el = row.current?.querySelector("[data-active]");
          pop(el);
          el?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
        }
        if (c.cue === "bump" && c.what === "filter") shake(row.current, c.delta);
      }, []),
    );
    return (
      <div ref={row} data-gesture-owner="x" style={{ ...CHIP_ROW, touchAction: "pan-x" }}>
        <Chip active={!!props.query} focused={!!props.searchFocused} icon={<Icon name="search" size={12} />} onClick={() => emit("search")}>
          {props.query || "Search"}
        </Chip>
        {props.filters.map((f) => (
          <Chip key={f.id || "all"} active={f.id === (value ?? "")} count={f.count} onClick={() => setValue(f.id)}>
            {f.title}
          </Chip>
        ))}
      </div>
    );
  },
);
