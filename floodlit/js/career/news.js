/* The inbox and the press. A message is { i, d: day, k: kind, h: heading,
   t: text, p: player, c: club, act: what you can do about it, stop, must }.
   stop halts the calendar when it arrives; must keeps it halted until it has
   been dealt with. */
(function (root) {
  'use strict';
  var FL = root.FL = root.FL || {};
  var N = FL.News = {}, W = FL.World, C = FL.Calendar, clamp = FL.clamp;

  N.put = function (w, m) {
    m.i = w.nn++; m.d = w.day; w.news.push(m);
    // keep what still matters and the latest hundred and fifty
    if (w.news.length > 190) { var n = w.news.length - 150; w.news = w.news.filter(function (q, i) { return i >= n || (q.act && !q.done && q.d > w.day - 20); }); }
    return m;
  };
  N.find = function (w, i) { for (var k = w.news.length - 1; k >= 0; k--) if (w.news[k].i === i) return w.news[k]; return null; };
  /* Things that cannot wait any longer. */
  N.must = function (w) { return w.news.filter(function (m) { return m.must && !m.done; }); };
  N.unread = function (w) { return w.news.filter(function (m) { return !m.read; }).length; };
  N.done = function (w, kind, id) { w.news.forEach(function (m) { if (m.act && m.act.k === kind && (id === undefined || m.act.id === id)) m.done = 1; }); };

  /* ---------- Press ---------- */

  /* fx: mor the squad's morale, conf the board, fans the stands, him the man
     asked about, bet 1 a boast, -1 playing it down (settled by the result). */
  var ASK = {
    derby: { q: '{o} next. How much does this one mean?', a: [
      { t: 'Everything. We are playing for the whole town.', fx: { fans: 6, mor: 2, bet: 1 }, r: 'The town loves it. You had better win.' },
      { t: 'Three points, the same as any other.', fx: { mor: 1 }, r: 'Calm words. The players look settled.' },
      { t: 'They are the favourites, not us.', fx: { fans: -3, bet: -1 }, r: 'Some of your own fans wince, but nobody will be shocked if you lose.' }] },
    big: { q: 'A big one coming up in the {c}. Can you beat {o}?', a: [
      { t: 'Yes. We fear nobody.', fx: { fans: 3, mor: 2, bet: 1 }, r: 'A bold headline. The result decides how it reads.' },
      { t: 'If we are at our best, we have a chance.', fx: { mor: 2 }, r: 'Fair and honest. The players like it.' },
      { t: 'A draw would do me.', fx: { mor: -2, bet: -1 }, r: 'The dressing room expected more belief.' }] },
    hammered: { q: 'That was a heavy defeat. What went wrong?', a: [
      { t: 'Blame me. I picked the team.', fx: { mor: 5, conf: -2 }, r: 'The players will not forget that. The board noted it too.' },
      { t: 'Some of them let the shirt down.', fx: { mor: -5, fans: 4 }, r: 'The fans agree. The dressing room goes quiet.' },
      { t: 'It happens. We move on.', fx: { fans: -1 }, r: 'Not much of a headline.' }] },
    flying: { q: 'You keep winning. How far can this go?', a: [
      { t: 'All the way. Why not us?', fx: { fans: 5, conf: 1, bet: 1 }, r: 'The scarves are out. Expectations go up with them.' },
      { t: 'One match at a time.', fx: { mor: 2 }, r: 'The old line, but the players take it to heart.' },
      { t: 'We have had some luck, too.', fx: { mor: -2, conf: 1, bet: -1 }, r: 'The board like the modesty. The players, less so.' }] },
    sinking: { q: 'Results have been poor. Are you the man to fix it?', a: [
      { t: 'Yes, and it starts with the next match.', fx: { conf: 2, bet: 1 }, r: 'Fighting talk. The board want to see it on the pitch.' },
      { t: 'The players are giving me everything.', fx: { mor: 5 }, r: 'They needed to hear it.' },
      { t: 'You would have to ask the board.', fx: { conf: -4, fans: 1 }, r: 'The chairman reads it over breakfast and puts his cup down.' }] },
    slump: { q: '{p} has gone off the boil. Will you leave him out?', a: [
      { t: 'No. He is my man.', fx: { him: 12 }, r: 'He will have read that.' },
      { t: 'Nobody has a right to play.', fx: { him: -8, mor: 2 }, r: 'The rest of the squad sit up. He does not look pleased.' },
      { t: 'I will tell him before I tell you.', fx: { him: 2, mor: 1 }, r: 'Kept in the family.' }] },
    window: { q: 'The window is open. Will you be spending?', a: [
      { t: 'We need new faces, and we will get them.', fx: { fans: 4, mor: -3 }, r: 'The fans are excited. A few players wonder who is making way.' },
      { t: 'I am happy with the men I have.', fx: { mor: 4, fans: -2 }, r: 'The players appreciate it.' },
      { t: 'That depends on the money upstairs.', fx: { conf: -3, fans: 2 }, r: 'The board feel the elbow in their ribs.' }] },
    star: { q: '{p} is playing superbly. Is he the best in the league?', a: [
      { t: 'I would not swap him for anybody.', fx: { him: 9, fans: 2 }, r: 'He pins the cutting inside his locker.' },
      { t: 'He is one of eleven.', fx: { him: -3, mor: 3 }, r: 'The other ten nod.' },
      { t: 'He can still get better.', fx: { him: 3, learn: 1 }, r: 'He takes it as it was meant.' }] }
  };
  N.ASK = ASK;

  /* The day before a match: is anybody waiting with a notebook? */
  N.press = function (w, f) {
    var you = w.you, r = W.rng(w), me = W.mine(w), opp = f.h === you.club ? f.a : f.h, last = C.last(w, you.club, 1)[0], run = me.run, wins = run.filter(function (v) { return v > 0; }).length, lost = run.filter(function (v) { return v < 0; }).length, k = '', p = null, men, hot;
    if (f.c === 'FR' || w.day - you.said < 6) return null;
    men = W.squad(w, you.club).filter(function (q) { return q.st.l5.length >= 4; }).sort(function (a, b) { return b.form - a.form; });
    hot = men[0];
    if (W.derby(you.club, opp)) k = 'derby';
    else if ((f.c === 'CUP' && f.rd >= 3) || (f.c === 'MER' && f.g === undefined)) k = 'big';
    else if (last && last.d > w.day - 9 && last.c !== 'FR' && (last.h === you.club ? last.s[1] - last.s[0] : last.s[0] - last.s[1]) >= 3 && r.chance(0.8)) k = 'hammered';
    else if (!r.chance(0.34)) return null;
    else if (run.length === 5 && wins >= 4) k = 'flying';
    else if (run.length === 5 && lost >= 3) k = 'sinking';
    else if (men.length && men[men.length - 1].form < -0.9 && men[men.length - 1].role <= 1 && r.chance(0.6)) { k = 'slump'; p = men[men.length - 1]; }
    else if (hot && hot.form > 1.2 && r.chance(0.7)) { k = 'star'; p = hot; }
    else if (C.window(w) && C.shuts(w) > 3) k = 'window';
    else return null;
    // the same question twice running makes for a dull paper
    if (k !== 'derby' && k !== 'big' && you.asked === k + (p ? p.id : '') && w.day - you.askedOn < 45) return null;
    you.said = w.day; you.asked = k + (p ? p.id : ''); you.askedOn = w.day;
    var text = ASK[k].q.replace('{o}', W.name(w, opp)).replace('{c}', C.SHORT[f.c]).replace('{p}', p ? W.full(p) : '');
    return N.put(w, { k: 'press', h: 'Press conference', t: text, act: { k: 'press', q: k, p: p ? p.id : 0, f: f.i }, p: p ? p.id : 0, stop: 1 });
  };

  /* What an answer does: [[who or what, how much]]. The screen shows this
     before you choose, and answer() makes it happen. */
  N.effects = function (w, m, i) {
    var x = ASK[m.act.q].a[i].fx, p = w.players[m.act.p], out = [];
    if (x.mor) out.push(['Dressing room', x.mor]);
    if (x.conf) out.push(['Board', x.conf]);
    if (x.fans) out.push(['Fans', x.fans]);
    if (x.him && p) out.push([p.l, x.him]);
    if (x.learn && p) out.push(['His training', x.learn]);
    return out;
  };
  N.risk = function (m, i) { var b = ASK[m.act.q].a[i].fx.bet; return b > 0 ? 'Win or look foolish' : b < 0 ? 'Softens a defeat' : ''; };

  /* Your answer. Returns { r: how it went down, fx: [[label, change]] } */
  N.answer = function (w, m, i) {
    var q = ASK[m.act.q], a = q.a[i], x = a.fx, me = W.mine(w), p = w.players[m.act.p], out = N.effects(w, m, i);
    m.done = 1; m.said = a.t; m.reply = a.r;
    if (!me) return { r: a.r, fx: [] };
    if (x.mor) { W.squad(w, me.id).forEach(function (s) { s.mor = clamp(s.mor + x.mor, 3, 99); }); }
    if (x.conf) { w.you.conf = clamp(w.you.conf + x.conf, 0, 100); }
    if (x.fans) { me.mood = clamp(me.mood + x.fans, 5, 99); }
    if (x.him && p) { if (x.him > 0) p.lift = Math.min(20, p.lift + x.him); else p.sulk = Math.max(-40, p.sulk + x.him * (p.per.tmp > 13 ? 1.6 : 1)); p.mor = clamp(p.mor + x.him * 0.5, 3, 99); }
    if (x.learn && p) p.spur = w.day + 28;      // four weeks of trying harder (career/people.js)
    if (x.bet) w.you.bet = { f: m.act.f, v: x.bet };
    m.fx = out;
    return { r: a.r, fx: out };
  };
  /* Words come home once the match is over. */
  N.settle = function (w, f, res) {
    var b = w.you.bet, me = W.mine(w);
    if (!b || b.f !== f.i || !me) return '';
    w.you.bet = null;
    if (b.v > 0 && res > 0) { me.mood = clamp(me.mood + 4, 5, 99); W.squad(w, me.id).forEach(function (s) { s.mor = clamp(s.mor + 2, 3, 99); }); return 'You said you would win, and you did. The fans are singing about it.'; }
    if (b.v > 0 && res < 0) { me.mood = clamp(me.mood - 5, 5, 99); w.you.conf = clamp(w.you.conf - 3, 0, 100); return 'Your brave words before the match are being read back to you.'; }
    if (b.v < 0 && res > 0) { W.squad(w, me.id).forEach(function (s) { s.mor = clamp(s.mor + 1, 3, 99); }); return 'You played it down, then won. Nicely done.'; }
    if (b.v < 0 && res < 0) { w.you.conf = clamp(w.you.conf + 1, 0, 100); return 'You had warned everybody it might go this way.'; }
    return '';
  };
})(typeof window !== 'undefined' ? window : globalThis);
