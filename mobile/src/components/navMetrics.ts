// Where the floating bottom navigation sits, in one place, so the bar, the
// tab screens' bottom padding and the toast all agree (spec 9.1).
export const NAV_HEIGHT = 64;
export const NAV_SIDE = 16;
export const NAV_MAX_WIDTH = 400;
/** Space between the last content on a tab screen and the top of the bar. */
export const NAV_CLEARANCE = 12;

/** The bar's distance from the bottom edge: the safe area plus 8, never under 12. */
export const navBottomOffset = (insetBottom: number): number => Math.max(insetBottom + 8, 12);

/** Bottom padding a tab screen needs so its last content clears the bar. */
export const tabBarSpace = (insetBottom: number): number =>
  NAV_HEIGHT + navBottomOffset(insetBottom) + NAV_CLEARANCE;
