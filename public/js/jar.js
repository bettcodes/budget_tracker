const SVG = 'http://www.w3.org/2000/svg';
const BODY = 'M28 18h44q0 8 8 12q8 4 8 14v56q0 14-14 14h-48q-14 0-14-14v-56q0-10 8-14q8-4 8-12z';
const TOP = 18;
const BOTTOM = 114;
let count = 0;

function shape(tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** A savings jar filled to a percentage. */
export function savingsJar(percent) {
  const clipId = `jar-${++count}`;
  const height = ((BOTTOM - TOP) * percent) / 100;
  const svg = shape('svg', {
    viewBox: '0 0 100 118', class: 'jar', role: 'img', 'aria-label': `Savings jar, ${percent}% full`,
  });
  const clip = shape('clipPath', { id: clipId });
  clip.append(shape('path', { d: BODY }));
  svg.append(
    clip,
    shape('path', { d: BODY, class: 'jar-glass' }),
    shape('rect', {
      x: 0, y: BOTTOM - height, width: 100, height, class: 'jar-money', 'clip-path': `url(#${clipId})`,
    }),
    shape('path', { d: BODY, class: 'jar-outline' }),
    shape('rect', { x: 22, y: 4, width: 56, height: 13, rx: 4, class: 'jar-lid' }),
  );
  const label = shape('text', { x: 50, y: 76, class: 'jar-text' });
  label.textContent = `${percent}%`;
  svg.append(label);
  return svg;
}

