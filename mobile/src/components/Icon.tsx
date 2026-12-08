// Icon: the one outlined icon family for the whole app.
// 24 grid, stroke 1.8, round caps and joins, no fill. Shapes are exactly the
// ones listed in the Ivory & Cobalt spec, section 1.5. Icons are decorative:
// they are hidden from assistive tech, and the control around them carries the
// accessibility label.
import React from "react";
import { Platform } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors } from "@/src/theme";

type Shape =
  | { d: string }
  | { c: readonly [cx: number, cy: number, r: number] }
  | { r: readonly [x: number, y: number, w: number, h: number, rx: number] };

const ICONS = {
  "alert-triangle": [{ d: "M12 4l9 15.5H3z" }, { d: "M12 10v4.5M12 17.3v.2" }],
  "arrow-right": [{ d: "M5 12h14M13 6l6 6-6 6" }],
  "arrow-up": [{ d: "M12 19V5M6 11l6-6 6 6" }],
  bell: [
    { d: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" },
    { d: "M10 20.5a2.2 2.2 0 0 0 4 0" },
  ],
  bookmark: [{ d: "M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" }],
  calendar: [{ r: [4, 5, 16, 15, 3] }, { d: "M4 10h16M8.5 3v4M15.5 3v4" }],
  check: [{ d: "M5 12.5l4.5 4.5L19 7.5" }],
  "chevron-down": [{ d: "M6 9l6 6 6-6" }],
  "chevron-left": [{ d: "M15 6l-6 6 6 6" }],
  "chevron-right": [{ d: "M9 6l6 6-6 6" }],
  "chevron-up": [{ d: "M6 15l6-6 6 6" }],
  clipboard: [
    { r: [5, 4.5, 14, 16.5, 2.5] },
    { r: [9, 2.5, 6, 4, 1.2] },
    { d: "M9 11.5h6M9 15.5h4" },
  ],
  clock: [{ c: [12, 12, 8.5] }, { d: "M12 7.5v5l3 2" }],
  copy: [
    { r: [8.5, 8.5, 11.5, 11.5, 2.5] },
    { d: "M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2" },
  ],
  "dots-horizontal": [{ c: [5.5, 12, 1.2] }, { c: [12, 12, 1.2] }, { c: [18.5, 12, 1.2] }],
  flag: [{ d: "M5 21V4M5 4.5h12l-2.5 4 2.5 4H5" }],
  globe: [
    { c: [12, 12, 8.5] },
    { d: "M3.5 12h17M12 3.5c2.5 2.5 3.5 5.3 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.3-3.5-8.5s1-6 3.5-8.5z" },
  ],
  grid: [
    { r: [4, 4, 7, 7, 2] },
    { r: [13, 4, 7, 7, 2] },
    { r: [4, 13, 7, 7, 2] },
    { r: [13, 13, 7, 7, 2] },
  ],
  handshake: [
    { d: "M3.5 8.5l4-2 4.5 1.5 4-1.5 4.5 2v7l-3 .5-5 3.5-5-3.5-4-.5z" },
    { d: "M12 8l-3 3.5 2.5 1.5L14 11" },
  ],
  heart: [
    { d: "M12 20s-7-4.4-7-9.6C5 7.5 7 6 9 6c1.6 0 2.6.9 3 2 .4-1.1 1.4-2 3-2 2 0 4 1.5 4 4.4 0 5.2-7 9.6-7 9.6z" },
  ],
  history: [{ d: "M4 12a8 8 0 1 0 2.5-5.8L4 8.5" }, { d: "M4 4.5v4h4M12 8v4.5l3 1.8" }],
  "image-up": [
    { r: [3, 4, 18, 16, 3] },
    { c: [8.5, 9.5, 1.5] },
    { d: "M4 17l4.5-4 3.5 3" },
    { d: "M16 17v-6M13.5 13.5L16 11l2.5 2.5" },
  ],
  info: [{ c: [12, 12, 8.5] }, { d: "M12 11v5.5M12 7.6v.2" }],
  lock: [{ r: [5, 10.5, 14, 10, 2.5] }, { d: "M8 10.5V8a4 4 0 0 1 8 0v2.5" }],
  "log-out": [{ d: "M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10M15 8l4 4-4 4M19 12H9.5" }],
  "message-dots": [
    { d: "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" },
    { d: "M8 11h.01M12 11h.01M16 11h.01" },
  ],
  "message-square": [
    { d: "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" },
  ],
  "pen-line": [{ d: "M4 20h16" }, { d: "M6 16l1-3.5L16 3.5a1.8 1.8 0 0 1 2.5 2.5L9.5 15z" }],
  pencil: [{ d: "M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" }, { d: "M14.5 6.5l3 3" }],
  plus: [{ d: "M12 5v14M5 12h14" }],
  refresh: [
    { d: "M20 11a8 8 0 0 0-14.5-4.5L4 8" },
    { d: "M4 4v4h4" },
    { d: "M4 13a8 8 0 0 0 14.5 4.5L20 16" },
    { d: "M20 20v-4h-4" },
  ],
  search: [{ c: [11, 11, 6.5] }, { d: "M16 16l4.5 4.5" }],
  trash: [{ d: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" }],
  user: [{ c: [12, 8, 4] }, { d: "M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6" }],
  users: [
    { c: [9, 8.5, 3.5] },
    { d: "M2.5 19.5c.6-3.2 3.2-5 6.5-5s5.9 1.8 6.5 5" },
    { d: "M16 5.3a3.5 3.5 0 0 1 0 6.4M18.5 14.9c1.7.7 2.7 2.2 3 4.6" },
  ],
  x: [{ d: "M6 6l12 12M18 6L6 18" }],
} as const satisfies Record<string, readonly Shape[]>;

export type IconName = keyof typeof ICONS;

export const ICON_NAMES = Object.keys(ICONS) as IconName[];

type Props = {
  name: IconName;
  size?: number;
  color?: string;
};

// Hidden from assistive tech. The web build renders a DOM svg, which only
// understands aria-hidden. Native needs its own three props.
const HIDDEN =
  Platform.OS === "web"
    ? ({ "aria-hidden": true } as const)
    : ({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: "no-hide-descendants",
      } as const);

export const Icon: React.FC<Props> = ({ name, size = 24, color = colors.text }) => {
  const shapes: readonly Shape[] = ICONS[name];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...HIDDEN}
    >
      {shapes.map((shape, i) => {
        if ("d" in shape) return <Path key={i} d={shape.d} />;
        if ("c" in shape) {
          return <Circle key={i} cx={shape.c[0]} cy={shape.c[1]} r={shape.c[2]} />;
        }
        return (
          <Rect
            key={i}
            x={shape.r[0]}
            y={shape.r[1]}
            width={shape.r[2]}
            height={shape.r[3]}
            rx={shape.r[4]}
          />
        );
      })}
    </Svg>
  );
};
