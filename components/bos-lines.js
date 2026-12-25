const FONT_SIZE = 10;
// Below this length there is no room for the text.
const MIN_LENGTH_FOR_TEXT = 34;

/**
 * Lightweight Charts plugin that draws each BOS as a line at the broken price,
 * from the candle that made it to the candle that closed beyond it.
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

  /** lines: [{ from, to, price, color, text, dashed }]; to null: right edge */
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

    for (const { from, to, price, color, text, dashed } of this.#lines) {
      const end = to === null ? mediaSize.width : timeScale.timeToCoordinate(to);
      // A start that is not loaded yet lies to the left of the chart.
      const start = timeScale.timeToCoordinate(from) ?? 0;
      const y = this.#series.priceToCoordinate(price);
      if (end === null || y === null || end < 0 || start > mediaSize.width) {
        continue;
      }

      context.strokeStyle = context.fillStyle = color;
      context.setLineDash(dashed ? [4, 4] : []);
      context.beginPath();
      context.moveTo(start, y);
      context.lineTo(end, y);
      context.stroke();

      const left = Math.max(start, 0);
      const right = Math.min(end, mediaSize.width);
      if (right - left >= MIN_LENGTH_FOR_TEXT) {
        context.fillText(text, (left + right) / 2, y - 2);
      }
    }

    context.setLineDash([]);
  }
}
