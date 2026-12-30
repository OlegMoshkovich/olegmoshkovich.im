export type InlineStyles = {
  styles: { offset: number; length: number; styles: string[] }[];
  keys: string[];
  values: string[];
};

export type TextBlock = {
  key: string;
  text: string;
  entityRanges: { offset: number; length: number; key: number }[];
  depth: number;
};

export type BlockMeta = {
  key: string;
  data: {
    textStyle?: string;
    lineHeight?: number;
    align?: string;
    paddings?: {
      left?: number;
      right?: number;
      top?: number;
      bottom?: number;
    };
  };
};

export type TextStyle = {
  key: string;
  type: string;
  inlineStyles: InlineStyles;
};

export type EntityMap = Record<
  string,
  {
    type: string;
    data: {
      url?: string;
      target?: string;
      linkStyle?: string;
    };
  }
>;

export type Picture = {
  num: number;
  lambdaUrl: string;
  width: number;
  height: number;
  id: string;
  cover?: boolean;
};

export type PhoneViewport = {
  hidden?: boolean;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  z?: number;
  blocksMeta?: BlockMeta[];
  styles?: TextStyle[];
  entityMap?: EntityMap;
};

export type MagWidget = {
  type: "background" | "text" | "slideshow" | "shape" | string;
  wid: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  z?: number;
  color?: string;
  bg_color?: string;
  bg_opacity?: number;
  weight?: number;
  tp?: string;
  blocks?: TextBlock[];
  blocksMeta?: BlockMeta[];
  styles?: TextStyle[];
  entityMap?: EntityMap;
  pictures?: Picture[];
  background?: string;
  theme_data?: {
    fill?: boolean;
    arrows?: boolean;
  };
  viewport_phone_portrait?: PhoneViewport;
};

export const DESKTOP_WIDTH = 1024;
export const PHONE_WIDTH = 320;
export const DESKTOP_PAGE_HEIGHTS = [3654, 1420] as const;
export const PHONE_PAGE_HEIGHTS = [5354, 2030] as const;
export const PHONE_BREAKPOINT = 768;

export function pictureSrc(lambdaUrl: string) {
  const name = lambdaUrl.split("/").pop() ?? "";
  return `/projects/${name}`;
}

export function hexToRgba(hex: string, opacity = 1) {
  const clean = hex.replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.repeat(2) : clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export function resolveWidget(widget: MagWidget, phone: boolean) {
  if (!phone) {
    return {
      hidden: false,
      x: widget.x ?? 0,
      y: widget.y ?? 0,
      w: widget.w ?? 0,
      h: widget.h ?? 0,
      z: widget.z ?? 1,
      blocksMeta: widget.blocksMeta ?? [],
      styles: widget.styles ?? [],
      entityMap: widget.entityMap ?? {},
    };
  }

  const vp = widget.viewport_phone_portrait ?? {};
  const hidden =
    Boolean(vp.hidden) ||
    (widget.type !== "background" && vp.x == null && vp.y == null);

  return {
    hidden,
    x: vp.x ?? widget.x ?? 0,
    y: vp.y ?? widget.y ?? 0,
    w: vp.w ?? widget.w ?? 0,
    h: vp.h ?? widget.h ?? 0,
    z: vp.z ?? widget.z ?? 1,
    blocksMeta: vp.blocksMeta ?? widget.blocksMeta ?? [],
    styles: vp.styles ?? widget.styles ?? [],
    entityMap: vp.entityMap ?? widget.entityMap ?? {},
  };
}
