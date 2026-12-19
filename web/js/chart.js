/* The one chart in the app: a horizontal bar per category, drawn by hand.
 *
 * Why bars and not a donut: with a dozen categories a donut turns into a
 * rainbow of thin slices, and reading "how much was Food" off an arc is hard.
 * A labelled bar answers that question at a glance, on a phone as well as on a
 * desktop. Each row is a legend entry and a bar at once.
 *
 * Canvas notes:
 *   - the backing store is scaled by devicePixelRatio, so text is crisp on
 *     retina screens instead of blurry;
 *   - colours are read from CSS custom properties, so the chart follows the
 *     theme without duplicating the palette here;
 *   - the bars grow in once, and not at all when the person asked for reduced
 *     motion.
 */
window.CategoryChart = (function () {
  'use strict';

  var ROW = 46;        // height of one category row
  var BAR = 6;         // bar thickness
  var DOT = 9;         // legend dot diameter
  var GAP = 8;         // space between the label line and the bar
  var FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }

  function truncate(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    var ellipsis = '…';
    var low = 0;
    var high = text.length;
    while (low < high) {
      var mid = Math.ceil((low + high) / 2);
      if (ctx.measureText(text.slice(0, mid) + ellipsis).width <= maxWidth) low = mid;
      else high = mid - 1;
    }
    return low > 0 ? text.slice(0, low) + ellipsis : '';
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Array<{label:string,value:number,color:string,formatted:string}>} items
   */
  function draw(canvas, items) {
    if (!canvas) return;
    if (canvas._frame) cancelAnimationFrame(canvas._frame);

    var host = canvas.parentElement;
    var width = Math.max(240, Math.floor(host.clientWidth));
    var height = Math.max(ROW, items.length * ROW);

    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.height = height + 'px';
    canvas.style.width = '100%';

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    var colors = {
      text: cssVar('--text'),
      muted: cssVar('--text-3'),
      track: cssVar('--surface-3'),
      border: cssVar('--border')
    };

    var max = items.reduce(function (top, item) {
      return Math.max(top, item.value);
    }, 0) || 1;

    var fontLabel = '500 13px ' + FONT_STACK;
    var fontAmount = '650 13px ' + FONT_STACK;
    var amountWidth = 0;

    ctx.font = fontAmount;
    items.forEach(function (item) {
      amountWidth = Math.max(amountWidth, ctx.measureText(item.formatted).width);
    });
    amountWidth = Math.ceil(amountWidth);

    var labelMax = width - DOT - 12 - amountWidth - 16;
    var ratios = items.map(function (item) { return Math.max(0.012, item.value / max); });

    function paint(progress) {
      ctx.clearRect(0, 0, width, height);

      items.forEach(function (item, index) {
        var top = index * ROW;
        var labelBaseline = top + 17;
        var barY = labelBaseline + GAP;

        // legend dot
        ctx.beginPath();
        ctx.fillStyle = item.color;
        ctx.arc(DOT / 2, labelBaseline - 4, DOT / 2, 0, Math.PI * 2);
        ctx.fill();

        // label
        ctx.font = fontLabel;
        ctx.fillStyle = colors.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(truncate(ctx, item.label, labelMax), DOT + 8, labelBaseline);

        // amount, right aligned
        ctx.font = fontAmount;
        ctx.fillStyle = colors.muted;
        ctx.textAlign = 'right';
        ctx.fillText(item.formatted, width, labelBaseline);

        // bar
        var trackY = barY;
        ctx.fillStyle = colors.track;
        roundRect(ctx, 0, trackY, width, BAR, BAR / 2);
        ctx.fill();

        var fillWidth = Math.max(BAR, width * ratios[index] * progress);
        ctx.fillStyle = item.color;
        roundRect(ctx, 0, trackY, fillWidth, BAR, BAR / 2);
        ctx.fill();
      });
    }

    if (reducedMotion) {
      paint(1);
      return;
    }

    var start = null;
    var duration = 620;
    function step(timestamp) {
      if (start === null) start = timestamp;
      var t = Math.min(1, (timestamp - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      paint(eased);
      if (t < 1) canvas._frame = requestAnimationFrame(step);
      else canvas._frame = null;
    }
    canvas._frame = requestAnimationFrame(step);
  }

  function describe(items) {
    if (!items.length) return 'No spending this month.';
    return 'Spending by category: ' + items.map(function (item) {
      return item.label + ' ' + item.formatted;
    }).join(', ') + '.';
  }

  return { draw: draw, describe: describe };
})();
