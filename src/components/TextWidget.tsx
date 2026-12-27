import type { CSSProperties, ReactNode } from "react";
import type {
  BlockMeta,
  EntityMap,
  InlineStyles,
  TextBlock,
  TextStyle,
} from "@/lib/mag";

function applyInline(
  css: CSSProperties,
  key: string,
  value: string,
): CSSProperties {
  switch (key) {
    case "FONT_SIZE":
      css.fontSize = `${value}px`;
      break;
    case "LETTER_SPACING":
      css.letterSpacing = `${value}px`;
      break;
    case "FONT_FAMILY":
      css.fontFamily = value;
      break;
    case "FONT_WEIGHT":
      css.fontWeight = value;
      break;
    case "FONT_STYLE":
      css.fontStyle = value;
      break;
    case "COLOR": {
      const hex = value.slice(0, 6);
      const alpha = value.length === 8 ? parseInt(value.slice(6), 16) / 255 : 1;
      css.color = `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${alpha})`;
      break;
    }
    case "FONT_VARIABLE": {
      const wght = value.split(";")[0]?.split("|")[1];
      if (wght) css.fontVariationSettings = `'wght' ${wght}`;
      break;
    }
    case "TEXT_TRANSFORM":
      css.textTransform = value as CSSProperties["textTransform"];
      break;
    default:
      break;
  }
  return css;
}

function styleAt(inline: InlineStyles | undefined, index: number): CSSProperties {
  const css: CSSProperties = {};
  if (!inline?.styles?.length) return css;
  for (const range of inline.styles) {
    if (index >= range.offset && index < range.offset + range.length) {
      for (const token of range.styles) {
        const [keyIndex, valueIndex] = token.split(";").map(Number);
        applyInline(css, inline.keys[keyIndex], inline.values[valueIndex]);
      }
    }
  }
  return css;
}

function uniformStyle(
  inline: InlineStyles | undefined,
  text: string,
): CSSProperties {
  if (!text) return {};
  const first = styleAt(inline, 0);
  for (let i = 1; i < text.length; i += 1) {
    if (!sameStyle(styleAt(inline, i), first)) return {};
  }
  return first;
}

function sameStyle(a: CSSProperties, b: CSSProperties) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function entityAt(
  ranges: TextBlock["entityRanges"],
  index: number,
): number | null {
  for (const range of ranges) {
    if (index >= range.offset && index < range.offset + range.length) {
      return range.key;
    }
  }
  return null;
}

function renderRuns(
  text: string,
  inline: InlineStyles | undefined,
  ranges: TextBlock["entityRanges"],
  entityMap: EntityMap,
): ReactNode {
  if (!text) return <br />;

  const nodes: ReactNode[] = [];
  let start = 0;
  while (start < text.length) {
    const currentStyle = styleAt(inline, start);
    const currentEntity = entityAt(ranges, start);
    let end = start + 1;
    while (
      end < text.length &&
      sameStyle(styleAt(inline, end), currentStyle) &&
      entityAt(ranges, end) === currentEntity
    ) {
      end += 1;
    }
    const chunk = text.slice(start, end);
    const content = Object.keys(currentStyle).length ? (
      <span style={currentStyle}>{chunk}</span>
    ) : (
      chunk
    );
    if (currentEntity != null && entityMap[String(currentEntity)]?.data.url) {
      const entity = entityMap[String(currentEntity)];
      nodes.push(
        <a
          key={`${start}-${end}`}
          className={entity.data.linkStyle ?? "link-1"}
          href={entity.data.url}
          target={entity.data.target ?? "_blank"}
          rel="noopener noreferrer"
        >
          {content}
        </a>,
      );
    } else {
      nodes.push(<span key={`${start}-${end}`}>{content}</span>);
    }
    start = end;
  }
  return nodes;
}

export function TextWidget({
  blocks,
  blocksMeta,
  styles,
  entityMap,
}: {
  blocks: TextBlock[];
  blocksMeta: BlockMeta[];
  styles: TextStyle[];
  entityMap: EntityMap;
}) {
  const metaByKey = new Map(blocksMeta.map((item) => [item.key, item.data]));
  const styleByKey = new Map(styles.map((item) => [item.key, item]));

  return (
    <div className="text-viewer">
      {blocks.map((block) => {
        const meta = metaByKey.get(block.key) ?? {};
        const inline = styleByKey.get(block.key)?.inlineStyles;
        const paddings = meta.paddings ?? {};
        const className = [
          "view-mode",
          "unstyled",
          meta.textStyle,
          meta.align,
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <p
            key={block.key}
            className={className}
            style={{
              ...uniformStyle(inline, block.text),
              lineHeight: meta.lineHeight ? `${meta.lineHeight}px` : undefined,
              paddingLeft: paddings.left,
              paddingRight: paddings.right,
              paddingTop: paddings.top,
              paddingBottom: paddings.bottom,
            }}
          >
            {renderRuns(block.text, inline, block.entityRanges, entityMap)}
          </p>
        );
      })}
    </div>
  );
}
