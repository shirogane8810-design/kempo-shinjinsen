/* Shared pamphlet SVG renderer for viewer and admin. */
(function (root) {
  'use strict';
  // 12/04 Claude: 閲覧用は「左右に山を分けて決勝を真ん中」の横向きの表にする。
  // スマホの幅に全体が収まり（上下左右に動かさなくてよい）、大学名は横書きで枠に収める。
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svgNode = (tag, attrs, text) => {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    if (text != null) node.textContent = text;
    return node;
  };
  const textWidth = (s, fs) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2000 ? fs : fs * 0.6), 0);

  // 長い名前は「〜大学」の後ろなどで2行に分ける。
  function splitName(s) {
    const chars = [...s];
    if (chars.length <= 7) return [s];
    const cut = s.indexOf('大学');
    let at = cut >= 2 && cut + 2 < chars.length ? cut + 2 : Math.ceil(chars.length / 2);
    if (chars.length - at > 8) at = Math.ceil(chars.length / 2);
    return [chars.slice(0, at).join(''), chars.slice(at).join('')];
  }

  function renderCompact(container, bracket, state, block, { onTeam, onMatch } = {}) {
    const matches = new Map(bracket.matches.map(m => [m.id, m])), view = KempoLogic.create(bracket, state);
    const tree = bracket.trees[block];
    const leavesOf = node => node.team != null ? [node] : node.children.flatMap(leavesOf);
    const halves = tree.children.map(leavesOf);
    const levels = Math.max(...tree.children.map(n => matches.get(n.match).level));
    const rows = Math.max(...halves.map(h => h.length));
    const W = 360, NW = 96, CG = 52, ROW = 27, BOX = 23, TOP = 16;
    const step = (W - CG - 2 * NW) / (2 * levels);
    const H = TOP + rows * ROW + 6;
    const svg = svgNode('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': block + 'トーナメント表' });
    svg.style.setProperty('--tree-color', block === '女子' ? '#D6587A' : '#306BB4');
    const lines = svgNode('g'), labels = svgNode('g'), teams = svgNode('g');
    svg.append(lines, teams, labels);

    function link(child, x, y, match, slot) {
      const won = state.results[match.id]?.winner === slot;
      lines.append(svgNode('path', { d: `M ${child.x} ${child.y} H ${x} V ${y}`,
        class: 'tree-line' + (won ? ' won' : ''), 'data-match': match.id, 'data-slot': slot }));
    }
    // 試合番号は、その試合から出ていく横線の上に置く（線や枠と重ならない）。
    function label(match, x, y, dir, len = step) {
      const result = state.results[match.id];
      const cx = x + dir * len / 2;
      const nodes = [svgNode('text', { x: cx, y: y - 2.5, 'text-anchor': 'middle', class: 'c-title' }, match.id)];
      if (result?.score) nodes.push(svgNode('text', { x: cx, y: y + 7.5, 'text-anchor': 'middle', class: 'c-score' }, result.score));
      place(match, nodes, cx, y - 2.5, textWidth(match.id, 7.4));
    }
    // 本部用（onMatch あり）は試合番号を押せる札にする。指で押しやすいよう、見えない当たり判定を広めに取る。
    function place(match, nodes, cx, base, w) {
      if (!onMatch) { labels.append(...nodes); return; }
      const result = state.results[match.id];
      const status = result ? 'done' : view.teams(match.id).every(n => n != null) ? 'ready' : 'waiting';
      const g = svgNode('g', { class: 'match-target ' + status, 'data-match': match.id, role: 'button', tabindex: 0,
        'aria-label': `${match.id} ${match.round} ${status === 'waiting' ? '相手待ち' : result ? '結果を直す' : '結果を入力'}` });
      g.append(svgNode('rect', { x: cx - 13, y: base - 11, width: 26, height: 22, class: 'c-hit' }),
        svgNode('rect', { x: cx - w / 2 - 2.5, y: base - 7.5, width: w + 5, height: 9.5, rx: 4.75, class: 'match-hit' }), ...nodes);
      g.addEventListener('click', () => onMatch(match.id));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onMatch(match.id); } });
      labels.append(g);
    }
    function teamBox(leaf, x0, y, right) {
      const team = bracket.teams[leaf.team], status = view.teamNext(leaf.team)?.status;
      const g = svgNode('g', { class: 'tree-click' + (status === 'eliminated' ? ' lost' : status === 'champion' ? ' champion' : ''),
        'data-team': leaf.team, ...(onTeam ? { tabindex: 0, role: 'button', 'aria-label': team.name + 'の次の試合' } : {}) });
      g.append(svgNode('title', {}, team.name));
      g.append(svgNode('rect', { x: x0, y: y - BOX / 2, width: NW, height: BOX, rx: 3, class: 'tree-box' }));
      const numW = 15;
      const nx = right ? x0 + NW - numW / 2 - 1 : x0 + numW / 2 + 1;
      g.append(svgNode('text', { x: nx, y: y + 3.3, 'text-anchor': 'middle', class: 'c-number' }, team.no));
      const tx0 = right ? x0 + 4 : x0 + numW + 2, avail = NW - numW - 6;
      const nameLines = splitName(team.short);
      if (team.suffix) nameLines[nameLines.length - 1] += ' ' + team.suffix;
      if (team.sub) nameLines.push(team.sub);
      const base = nameLines.length === 1 ? 9.5 : 8.6;
      const sizes = nameLines.map((s, i) => Math.min(team.sub && i === nameLines.length - 1 ? 6.8 : base, avail / textWidth(s, 1)));
      const lead = nameLines.length === 1 ? 0 : 1.15;
      const total = sizes.reduce((a, s) => a + s * (lead || 1), 0);
      let cy = y - total / 2;
      nameLines.forEach((s, i) => {
        cy += sizes[i] * (lead || 1);
        g.append(svgNode('text', { x: tx0, y: cy - sizes[i] * 0.18, 'font-size': sizes[i].toFixed(2),
          class: team.sub && i === nameLines.length - 1 ? 'tree-sub' : 'tree-team' }, s));
      });
      if (onTeam) {
        g.addEventListener('click', () => onTeam(leaf.team));
        g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTeam(leaf.team); } });
      }
      teams.append(g);
    }
    function drawHalf(root, leaves, right) {
      const dir = right ? -1 : 1;
      const offset = TOP + (rows - leaves.length) * ROW / 2 + ROW / 2;
      const ys = new Map(leaves.map((leaf, i) => [leaf.team, offset + i * ROW]));
      const edge = right ? W - NW : NW;
      leaves.forEach(leaf => teamBox(leaf, right ? W - NW : 0, ys.get(leaf.team), right));
      function walk(node) {
        if (node.team != null) return { x: edge, y: ys.get(node.team) };
        const children = node.children.map(walk), match = matches.get(node.match);
        const x = edge + dir * step * match.level, y = (children[0].y + children[1].y) / 2;
        children.forEach((child, slot) => link(child, x, y, match, slot));
        label(match, x, y, dir, node === root ? Math.abs(W / 2 - x) : step);
        return { x, y };
      }
      return walk(root);
    }
    const left = drawHalf(tree.children[0], halves[0], false);
    const right = drawHalf(tree.children[1], halves[1], true);
    const final = matches.get(tree.match), mid = (left.y + right.y) / 2, center = W / 2;
    link(left, center, mid, final, 0);
    link(right, center, mid, final, 1);
    const result = state.results[final.id];
    const fy = Math.min(left.y, right.y) - 30;
    const finalNodes = [svgNode('text', { x: center, y: fy, 'text-anchor': 'middle', class: 'c-final' }, '決勝'),
      svgNode('text', { x: center, y: fy + 9, 'text-anchor': 'middle', class: 'c-title' }, `${final.court}コート`)];
    if (result?.score) finalNodes.push(svgNode('text', { x: center, y: fy + 18, 'text-anchor': 'middle', class: 'c-score' }, result.score));
    place(final, finalNodes, center, fy, textWidth('決勝', 9));
    container.classList.add('compact');
    container.replaceChildren(svg);
  }

  function render(container, bracket, state, block, options = {}) {
    if (options.layout === 'compact') return renderCompact(container, bracket, state, block, options);
    container.classList.remove('compact');
    const { onTeam, onMatch } = options;
    const ns = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs, text) => {
      const node = document.createElementNS(ns, tag);
      Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
      if (text != null) node.textContent = text;
      return node;
    };
    const matches = new Map(bracket.matches.map(m => [m.id, m])), view = KempoLogic.create(bracket, state);
    const tree = bracket.trees[block];
    const leavesOf = node => node.team != null ? [node] : node.children.flatMap(leavesOf);
    const halves = tree.children.map(leavesOf);
    // make_tournament.py の build_page と同じ用紙座標。見出しとルール部分は除く。
    const marginLeft = 26.2, marginRight = 575.2, top = 97.5, boxHeight = 140;
    const bottom = block === '男子' ? 841.89 - 20 - 8 : 586 - 44.2 - 8;
    const pitch = Math.min(40.02, (marginRight - marginLeft) / (Math.max(...halves.map(h => h.length)) - 1 + 0.713));
    const boxWidth = pitch * 0.713;
    const levels = Math.max(...tree.children.map(n => matches.get(n.match).level));
    const step = Math.min(50, (bottom - top - 2 * boxHeight) / (2 * levels + 1.6));
    const svg = svgEl('svg', { viewBox: `12 ${top - 12} 577.4 ${bottom - top + 24}`,
      role: 'group', 'aria-label': block + 'トーナメント表' });
    svg.style.setProperty('--tree-color', block === '女子' ? '#D6587A' : '#306BB4');
    const lines = svgEl('g'), labels = svgEl('g'), teams = svgEl('g');
    svg.append(lines, labels, teams);

    function branch(child, x, y, match, slot) {
      const won = state.results[match.id]?.winner === slot;
      // 合流する横線も中点で分け、勝った側の経路だけを色付けする。
      lines.append(svgEl('path', { d: `M ${child.x} ${child.y} V ${y} H ${x}`,
        class: 'tree-line' + (won ? ' won' : ''), 'data-match': match.id, 'data-slot': slot }));
    }
    function matchLabel(match, x, y, down, final = false) {
      const result = state.results[match.id];
      const label = svgEl('text', { x, y, 'text-anchor': final ? 'start' : 'middle',
        class: 'tree-title' + (final ? ' tree-final' : ''), 'data-match': match.id },
      final ? `決勝　${match.court}コート` : match.id);
      if (result?.score) label.append(svgEl('tspan', { dx: 5, class: 'tree-score' }, result.score));
      if (onMatch) {
        const status = result ? 'done' : view.teams(match.id).every(n => n != null) ? 'ready' : 'waiting';
        const target = svgEl('g', { class: 'match-target ' + status, 'data-match': match.id,
          role: 'button', tabindex: 0, 'aria-label': `${match.id} ${match.round} ${status === 'waiting' ? '相手待ち' : result ? '結果を直す' : '結果を入力'}` });
        // 11/24 Claude: 札は文字の幅ぴったりの小さな角丸にする（大きな四角がチーム枠や隣の札に重なっていたため）。閲覧用には追加しない。
        const fs = final ? 10 : 9;
        const textW = s => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2000 ? fs : fs * 0.56), 0);
        const w = textW(final ? `決勝　${match.court}コート` : match.id) + (result?.score ? 5 + textW(result.score) : 0) + 8;
        const h = fs + 4;
        target.append(svgEl('rect', { x: final ? x - 4 : x - w / 2, y: y - fs - 0.5,
          width: w, height: h, rx: h / 2, class: 'match-hit' }), label);
        target.addEventListener('click', () => onMatch(match.id));
        target.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onMatch(match.id); }
        });
        labels.append(target);
      } else labels.append(label);
      if (result?.note) labels.append(svgEl('text', { x, y: y + (final ? 11 : down ? -9.5 : 8),
        'text-anchor': final ? 'start' : 'middle', class: 'tree-note' }, result.note));
    }
    function teamBox(leaf, x, y) {
      const team = bracket.teams[leaf.team], status = view.teamNext(leaf.team)?.status;
      const g = svgEl('g', { class: 'tree-click' + (status === 'eliminated' ? ' lost' : status === 'champion' ? ' champion' : ''),
        'data-team': leaf.team, ...(onTeam ? { tabindex: 0, role: 'button', 'aria-label': team.name + 'の次の試合' } : {}) });
      g.append(svgEl('title', {}, team.name));
      g.append(svgEl('rect', { x: x - boxWidth / 2, y, width: boxWidth, height: boxHeight, class: 'tree-box' }));
      g.append(svgEl('text', { x, y: y + 15, 'text-anchor': 'middle', class: 'tree-number' }, team.no));
      // 原稿と同じ収まり計算。長い大学名と合同の所属名も枠内に全文を置く。
      const need = Array.from(team.short).length * 9 * 1.02 + (team.suffix ? 9 * 1.1 : 0) + Array.from(team.sub).length * 6.5 * 1.02;
      const size = 9 * Math.min(1, (boxHeight - 22 - 6) / need);
      let cursor = y + 22;
      function vertical(text, fontSize, cls) {
        if (!text) return;
        g.append(svgEl('text', { x, y: cursor, class: cls, 'font-size': fontSize,
          'writing-mode': 'vertical-rl', 'text-orientation': 'mixed', 'letter-spacing': fontSize * 0.02 }, text));
        cursor += Array.from(text).length * fontSize * 1.02;
      }
      vertical(team.short, size, 'tree-team');
      if (team.suffix) {
        g.append(svgEl('text', { x, y: cursor + size * 0.9, 'text-anchor': 'middle',
          'font-size': size * 0.9, class: 'tree-suffix' }, team.suffix));
        cursor += size * 1.1;
      }
      vertical(team.sub, 6.5 * size / 9, 'tree-sub');
      if (onTeam) {
        g.addEventListener('click', () => onTeam(leaf.team));
        g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTeam(leaf.team); } });
      }
      teams.append(g);
    }
    function drawHalf(root, leaves, down) {
      const edge = down ? top + boxHeight : bottom - boxHeight;
      const width = pitch * (leaves.length - 1) + boxWidth;
      const x0 = (marginLeft + marginRight - width) / 2 + boxWidth / 2;
      const xs = new Map(leaves.map((leaf, i) => [leaf.team, x0 + pitch * i]));
      leaves.forEach(leaf => teamBox(leaf, xs.get(leaf.team), down ? top : bottom - boxHeight));
      // draw_half と同じく、子の中点と回戦 level で座標を決める（シードも保持）。
      function walk(node) {
        if (node.team != null) return { x: xs.get(node.team), y: edge };
        const children = node.children.map(walk), match = matches.get(node.match);
        const x = (children[0].x + children[1].x) / 2;
        const y = edge + (down ? 1 : -1) * step * match.level;
        children.forEach((child, slot) => branch(child, x, y, match, slot));
        matchLabel(match, x, y + (down ? -3 : 10), down);
        return { x, y };
      }
      return walk(root);
    }
    const upper = drawHalf(tree.children[0], halves[0], true);
    const lower = drawHalf(tree.children[1], halves[1], false);
    const final = matches.get(tree.match), mid = (upper.y + lower.y) / 2;
    const center = (upper.x + lower.x) / 2;
    branch(upper, center, mid, final, 0);
    branch(lower, center, mid, final, 1);
    matchLabel(final, Math.max(upper.x, lower.x) + 5, mid + 3.5, true, true);
    const left = container.scrollLeft;
    container.replaceChildren(svg); container.scrollLeft = left;
  }

  root.KempoBracketView = { render };
})(globalThis);
