/* Two small pixel fonts drawn from bit rows: a 5x7 face for headlines and
   the scoreboard, and a 3x5 face for labels and advertising boards. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};

  // seven rows per glyph, five bits per row, written as base-32 digits
  var BIG = {
    A: 'ehhvhhh', B: 'uhhuhhu', C: 'fgggggf', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'fggjhhf', H: 'hhhvhhh',
    I: 'e44444e', J: '71111he', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hplljhh', O: 'ehhhhhe', P: 'uhhuggg',
    Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhaa4', W: 'hhhllrh', X: 'hha4ahh', Y: 'hhaa444', Z: 'v1248gv',
    0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'u11e11u', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124488', 8: 'ehhehhe', 9: 'ehhf12c',
    '-': '000e000', '.': '0000044', ',': '0000448', ':': '0440440', '!': '4444404', "'": '4480000', '/': '1122488', '&': '8kk8lid', '+': '044v440', '?': 'eh12404', '(': '2444442', ')': '8444448', '%': 'op248j3'
  };
  // five rows per glyph, three bits per row
  var SMALL = {
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447',
    M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
    0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757', 7: '71122', 8: '75757', 9: '75716',
    '-': '00700', '.': '00002', ':': '02020', '!': '22202', "'": '22000', '/': '11244', '&': '25257', '+': '02720', '%': '51245', ',': '00024', '?': '61202'
  };

  function build(src, w) {
    var out = {};
    for (var ch in src) out[ch] = src[ch].split('').map(function (c) { return parseInt(c, 32); });
    out.w = w;
    return out;
  }
  var FACE = { big: build(BIG, 5), small: build(SMALL, 3) };
  FL.FONT = FACE;

  FL.textWidth = function (str, face) { return String(str).length * (FACE[face || 'big'].w + 1) - 1; };

  /* Draw text with its top-left at (x,y). size is whole pixels per dot.
     skew of -0.5 or 0.5 slants it along an isometric wall. */
  FL.text = function (ctx, str, x, y, color, face, size, skew) {
    var F = FACE[face || 'big'], w = F.w, s = size || 1;
    str = String(str).toUpperCase();
    ctx.fillStyle = color;
    for (var i = 0; i < str.length; i++) {
      var g = F[str[i]];
      if (g) for (var r = 0; r < g.length; r++) {
        if (skew) {
          for (var c = 0; c < w; c++) if (g[r] >> (w - 1 - c) & 1) ctx.fillRect(x + c * s, y + r * s + Math.floor((x + c) * skew) - Math.floor(x * skew), s, s);
        } else {
          // join neighbouring dots into one rectangle
          for (var c0 = 0; c0 < w; c0++) {
            if (!(g[r] >> (w - 1 - c0) & 1)) continue;
            var c1 = c0; while (c1 + 1 < w && (g[r] >> (w - 2 - c1) & 1)) c1++;
            ctx.fillRect(x + c0 * s, y + r * s, (c1 - c0 + 1) * s, s);
            c0 = c1;
          }
        }
      }
      x += (w + 1) * s;
      if (skew) y += Math.round((w + 1) * skew * 2) / 2;
    }
  };

  /* Text with a one-dot dark edge, for reading over grass. */
  FL.textOut = function (ctx, str, x, y, color, face, size, edge) {
    var s = size || 1;
    for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) if (dx || dy) FL.text(ctx, str, x + dx * s, y + dy * s, edge || '#0b1220', face, s);
    FL.text(ctx, str, x, y, color, face, s);
  };
})(typeof window !== 'undefined' ? window : globalThis);
