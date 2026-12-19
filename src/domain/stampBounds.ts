import type { StampGeometry } from "./stampLayout";
import type { StampSettings } from "./stampSettings";

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How far a soft shadow reaches past the text box, in multiples of the base font size. */
const SHADOW_REACH = 0.8;
const CARD_OUTLINE_REACH = 0.1;

function paddingFor(geometry: StampGeometry, settings: StampSettings): number {
  if (settings.bgStyle === "card") return Math.ceil(geometry.baseSize * CARD_OUTLINE_REACH) + 2;
  return Math.ceil(geometry.baseSize * SHADOW_REACH);
}

function clampToImage(left: number, top: number, right: number, bottom: number, width: number, height: number): Region {
  const x = Math.max(0, Math.floor(left));
  const y = Math.max(0, Math.floor(top));
  return {
    x,
    y,
    width: Math.max(1, Math.min(width, Math.ceil(right)) - x),
    height: Math.max(1, Math.min(height, Math.ceil(bottom)) - y),
  };
}

/** The pixels the stamp can change: all of them lie inside this rectangle, so it is all that must be kept to undo the stamp. */
export function stampRegion(geometry: StampGeometry, settings: StampSettings, width: number, height: number): Region {
  const padding = paddingFor(geometry, settings);
  const { boxX, boxY, boxWidth, boxHeight } = geometry;
  const box = { left: boxX - padding, top: boxY - padding, right: boxX + boxWidth + padding, bottom: boxY + boxHeight + padding };
  if (settings.bgStyle !== "band") return clampToImage(box.left, box.top, box.right, box.bottom, width, height);
  // A band spans the full width, and the text of a top band reaches a little past its lower edge.
  const bandBottom = geometry.bandY + geometry.bandHeight;
  return clampToImage(0, Math.min(geometry.bandY, box.top), width, Math.max(bandBottom, box.bottom), width, height);
}
