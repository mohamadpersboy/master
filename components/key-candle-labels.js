const FONT_SIZE = 11;
const HEIGHT = 18;
const GAP = 6;
const DOT_RADIUS = 3;
// Below this candle width there is no room for text, so only dots are drawn.
const MIN_SPACING_FOR_TEXT = 5;

/**
 * Lightweight Charts plugin that names the key candles. The built-in markers
 * overlap when key candles are next to each other; these move away until each
 * one has its own place, with a line back to its candle.
 */
export default class KeyCandleLabels {
  #labels = [];
  #chart = null;
  #series = null;
  #requestUpdate = null;
  #fontFamily;

  constructor(fontFamily) {
    this.#fontFamily = fontFamily;
  }

  attached({ chart, series, requestUpdate }) {
    this.#chart = chart;
    this.#series = series;
    this.#requestUpdate = requestUpdate;
  }

  detached() {
    this.#chart = this.#series = this.#requestUpdate = null;
  }

  /** labels: [{ time, side, text, color, textColor, alwaysText }] */
  setLabels(labels) {
    this.#labels = labels;
    this.#requestUpdate?.();
  }

  paneViews() {
    return [
      {
        zOrder: () => "top",
        renderer: () => ({
          draw: (target) =>
            target.useMediaCoordinateSpace((scope) => this.#draw(scope)),
        }),
      },
    ];
  }

  #draw({ context, mediaSize }) {
    if (!this.#chart) return;

    const timeScale = this.#chart.timeScale();
    const showText = timeScale.options().barSpacing >= MIN_SPACING_FOR_TEXT;
    const labels = [];

    context.font = `600 ${FONT_SIZE}px ${this.#fontFamily}`;
    context.textBaseline = "middle";
    context.textAlign = "left";

    for (const label of this.#labels) {
      const x = timeScale.timeToCoordinate(label.time);
      if (x === null || x < -100 || x > mediaSize.width + 100) continue;

      const withText = showText || label.alwaysText;
      const width = withText
        ? context.measureText(label.text).width + 20
        : DOT_RADIUS * 2;
      const height = withText ? HEIGHT : DOT_RADIUS * 2;

      const left = x - width / 2;
      const candleEdge = this.#edge(x, x, label.side);
      const direction = label.side === "above" ? -1 : 1;
      let y =
        this.#edge(left, left + width, label.side) +
        direction * (GAP + height / 2);

      // Every step moves past one label, so this ends.
      let blocker;
      const overlaps = (other) =>
        Math.abs(other.x - x) < (other.width + width) / 2 + 2 &&
        Math.abs(other.y - y) < (other.height + height) / 2 + 2;
      while ((blocker = labels.find(overlaps))) {
        y = blocker.y + direction * ((blocker.height + height) / 2 + 2.5);
      }
      labels.push({
        ...label,
        x,
        y,
        left,
        width,
        height,
        withText,
        lineFrom: candleEdge + direction * 2,
      });
    }

    // Lines go first, so none of them crosses the text of another label.
    context.lineWidth = 1;
    for (const { color, x, y, withText, lineFrom } of labels) {
      if (!withText) continue;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(x, lineFrom);
      context.lineTo(x, y);
      context.stroke();
    }

    for (const label of labels) {
      const { color, textColor, text, x, y, left, width, height } = label;

      if (label.withText) {
        context.fillStyle = "#ffffff";
        context.strokeStyle = color;
        context.beginPath();
        context.roundRect(left, y - height / 2, width, height, 4);
        context.fill();
        context.stroke();

        context.fillStyle = textColor;
        context.fillText(text, left + 15, y + 0.5);
      }

      context.fillStyle = color;
      context.beginPath();
      context.arc(label.withText ? left + 8 : x, y, DOT_RADIUS, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** The outermost price, in pixels, of the candles between two x positions. */
  #edge(left, right, side) {
    const timeScale = this.#chart.timeScale();
    const from = Math.floor(timeScale.coordinateToLogical(left) ?? 0);
    const to = Math.ceil(timeScale.coordinateToLogical(right) ?? 0);
    let edge = null;

    for (let index = from; index <= to; index += 1) {
      const candle = this.#series.dataByIndex(index);
      if (!candle) continue;

      const y = this.#series.priceToCoordinate(
        side === "above" ? candle.high : candle.low
      );
      if (edge === null) edge = y;
      else edge = side === "above" ? Math.min(edge, y) : Math.max(edge, y);
    }

    return edge ?? 0;
  }
}
