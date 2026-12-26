const FONT_SIZE = 10;
// Below this length there is no room for the text.
const MIN_LENGTH_FOR_TEXT = 34;

/**
 * Lightweight Charts plugin that draws each BOS as a line at the broken price,
 * from the candle that made it to the candle that closed beyond it. When a wick
 * moved the level, the part before it is dashed at the original price. With
 * percents50, the move that made the level is drawn from its start to the level,
 * its middle is dotted, and the area between the middle and the level is tinted.
 * Zones (FVG and OB) are boxes from their candle to the end of the line.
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
   * lines: [{ from, to, price, color, text, dashed, origin, start, percents50, zones }]
   * to null: the right edge. origin and start: { time, price } of the original
   * level and of the move that made it. zones:
   * [{ time, high, low, color, name, named, nameBelow }]; named: write the name
   * also when the box is short.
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
      let end = to === null ? mediaSize.width : timeScale.timeToCoordinate(to);
      // A start that is not loaded yet lies to the left of the chart.
      let levelStart = timeScale.timeToCoordinate(from) ?? 0;
      const y = this.#series.priceToCoordinate(price);
      if (end === null || y === null || end < 0 || levelStart > mediaSize.width) {
        continue;
      }

      // Inside a single candle, the line is as wide as that candle.
      if (levelStart === end) {
        const half = timeScale.options().barSpacing / 2;
        levelStart -= half;
        end += half;
      }

      const originStart = origin
        ? (timeScale.timeToCoordinate(origin.time) ?? 0)
        : levelStart;
      const originY = origin
        ? this.#series.priceToCoordinate(origin.price)
        : y;
      const left = Math.max(originStart, 0);
      const right = Math.min(end, mediaSize.width);
      const half =
        percents50 == null ? null : this.#series.priceToCoordinate(percents50);

      for (const zone of line.zones ?? []) this.#drawZone(context, zone, end);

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
        const moveStart = line.start
          ? timeScale.timeToCoordinate(line.start.time)
          : null;
        if (moveStart !== null) {
          context.setLineDash([]);
          context.globalAlpha = 0.5;
          context.beginPath();
          context.moveTo(
            moveStart,
            this.#series.priceToCoordinate(line.start.price)
          );
          context.lineTo(originStart, originY);
          context.stroke();
          context.globalAlpha = 1;
        }
        context.setLineDash([2, 4]);
        context.beginPath();
        context.moveTo(moveStart ?? originStart, half);
        context.lineTo(end, half);
        context.stroke();
        if (right - left >= MIN_LENGTH_FOR_TEXT) {
          context.fillText("50%", (left + right) / 2, half - 2);
        }
      }

      if (originStart < levelStart) {
        context.setLineDash([4, 4]);
        context.beginPath();
        context.moveTo(originStart, originY);
        context.lineTo(levelStart, originY);
        context.stroke();
      }

      context.setLineDash(dashed ? [4, 4] : []);
      context.beginPath();
      context.moveTo(levelStart, y);
      context.lineTo(end, y);
      context.stroke();

      if (right - left >= MIN_LENGTH_FOR_TEXT) {
        context.fillText(text, (left + right) / 2, originY - 2);
      }
    }

    context.setLineDash([]);
  }

  #drawZone(context, zone, end) {
    const { time, high, low, color, name, named, nameBelow } = zone;
    const timeScale = this.#chart.timeScale();
    // Whole candles, so the box is visible when it lies inside a single one.
    const halfBar = timeScale.options().barSpacing / 2;
    const left = (timeScale.timeToCoordinate(time) ?? 0) - halfBar;
    const top = this.#series.priceToCoordinate(high);
    const width = end + halfBar - left;
    const height = this.#series.priceToCoordinate(low) - top;

    context.strokeStyle = context.fillStyle = color;
    context.setLineDash([]);
    context.globalAlpha = 0.2;
    context.fillRect(left, top, width, height);
    context.globalAlpha = 1;
    context.strokeRect(left, top, width, height);
    if (named || width >= MIN_LENGTH_FOR_TEXT) {
      context.textBaseline = nameBelow ? "top" : "bottom";
      context.fillText(
        name,
        left + width / 2,
        nameBelow ? top + height + 3 : top - 2
      );
      context.textBaseline = "bottom";
    }
  }
}
