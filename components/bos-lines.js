const FONT_SIZE = 10;
// Below this length there is no room for the text.
const MIN_LENGTH_FOR_TEXT = 34;

/**
 * Lightweight Charts plugin that draws each BOS as a line at the broken price,
 * from the candle that made it to the candle that closed beyond it. When a wick
 * moved the level, the part before it is dashed at the original price. With
 * percents50, that price is dotted and the area up to the level is tinted.
 */
export default class BosLines {
  #lines = [];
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

  /**
   * lines: [{ from, to, price, color, text, dashed, origin, percents50 }]
   * to null: the right edge. origin: { time, price } of the original level.
   */
  setLines(lines) {
    this.#lines = lines;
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

    context.font = `700 ${FONT_SIZE}px ${this.#fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.lineWidth = 1.5;

    for (const line of this.#lines) {
      const { from, to, price, color, text, dashed, origin, percents50 } =
        line;
      const end = to === null ? mediaSize.width : timeScale.timeToCoordinate(to);
      // A start that is not loaded yet lies to the left of the chart.
      const start = timeScale.timeToCoordinate(from) ?? 0;
      const y = this.#series.priceToCoordinate(price);
      if (end === null || y === null || end < 0 || start > mediaSize.width) {
        continue;
      }

      const originStart = origin
        ? (timeScale.timeToCoordinate(origin.time) ?? 0)
        : start;
      const originY = origin
        ? this.#series.priceToCoordinate(origin.price)
        : y;
      const left = Math.max(originStart, 0);
      const right = Math.min(end, mediaSize.width);
      const half =
        percents50 == null ? null : this.#series.priceToCoordinate(percents50);

      context.strokeStyle = context.fillStyle = color;

      if (half !== null) {
        context.globalAlpha = 0.08;
        context.fillRect(
          left,
          Math.min(originY, half),
          right - left,
          Math.abs(originY - half)
        );
        context.globalAlpha = 1;
        context.setLineDash([2, 4]);
        context.beginPath();
        context.moveTo(originStart, half);
        context.lineTo(end, half);
        context.stroke();
        if (right - left >= MIN_LENGTH_FOR_TEXT) {
          context.fillText("50%", (left + right) / 2, half - 2);
        }
      }

      if (originStart < start) {
        context.setLineDash([4, 4]);
        context.beginPath();
        context.moveTo(originStart, originY);
        context.lineTo(start, originY);
        context.stroke();
      }

      context.setLineDash(dashed ? [4, 4] : []);
      context.beginPath();
      context.moveTo(start, y);
      context.lineTo(end, y);
      context.stroke();

      if (right - left >= MIN_LENGTH_FOR_TEXT) {
        context.fillText(text, (left + right) / 2, originY - 2);
      }
    }

    context.setLineDash([]);
  }
}
