(function () {
  const { register, icons } = window.Toolbox;
  const { escapeHtml, uid, relativeDate } = window.Utils;

  const STORAGE_KEY = 'savings-jar';
  const MAX_AMOUNT = 99_999_999;
  const DEFAULT_GOAL = 5000;
  const DENOMINATIONS = [100, 50, 20, 10, 5, 1];

  // 每个面额在现金堆里的起始位置（百分比）与逐张错开的步长。
  // 同一面额有几张就叠几张，像真的把钱一张张错开放在桌上。
  // jitter 让每张钞的角度和位置略有差异，避免排成一排太机械。
  const NOTE_LAYOUT = {
    1: { x: 30, y: 1, r: 7, dx: 3.2, dy: 2.4, dr: 2.6, jitter: 3.2 },
    5: { x: 50, y: 20, r: 14, dx: -2.6, dy: 2.6, dr: -2.2, jitter: 3.6 },
    10: { x: 0, y: 24, r: -14, dx: 2.8, dy: 2.2, dr: 2.4, jitter: 3.4 },
    20: { x: 42, y: 5, r: 10, dx: -2.4, dy: 2.8, dr: -2.8, jitter: 3.8 },
    50: { x: 4, y: 42, r: -10, dx: 3, dy: 2.2, dr: 2.6, jitter: 3.4 },
    100: { x: 18, y: 34, r: -6, dx: 4.4, dy: 3, dr: 4.2, jitter: 4.2 }
  };

  const NOTE_Z = { 1: 10, 5: 20, 10: 30, 20: 40, 50: 50, 100: 60 };
  const MAX_VISIBLE_NOTES = 5;

  // 固定的伪随机序列，保证每次渲染错位一致，不会闪。
  const JITTER_SEQUENCE = [0, 0.62, -0.38, 0.85, -0.71, 0.24, -0.93, 0.47, -0.15, 0.7];

  const DENOM_COLORS = {
    100: '#c04b51',
    50: '#5d8f68',
    20: '#a97744',
    10: '#4f7a9f',
    5: '#806793',
    1: '#7f9b5c'
  };

  function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(number)));
  }

  function formatMoney(value) {
    return Math.round(Number(value) || 0).toLocaleString('zh-CN');
  }

  function normalizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((entry) => entry && (entry.type === 'deposit' || entry.type === 'withdraw'))
      .slice(0, 300)
      .map((entry) => ({
        id: String(entry.id || uid('money')),
        type: entry.type,
        amount: clampInt(entry.amount, 1, MAX_AMOUNT, 0),
        note: String(entry.note || '').slice(0, 30),
        at: Number(entry.at) || Date.now()
      }))
      .filter((entry) => entry.amount > 0);
  }

  function normalizeState(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    return {
      balance: clampInt(source.balance, 0, MAX_AMOUNT, 0),
      goal: clampInt(source.goal, 1, MAX_AMOUNT, DEFAULT_GOAL),
      history: normalizeHistory(source.history),
      updatedAt: Number(source.updatedAt) || 0
    };
  }

  function breakdown(total) {
    let remaining = Math.max(0, Math.round(Number(total) || 0));
    return DENOMINATIONS.map((value) => {
      const count = Math.floor(remaining / value);
      remaining -= count * value;
      return { value, count };
    }).filter((item) => item.count > 0);
  }

  function breakdownText(total, limit) {
    const items = breakdown(total);
    const parts = items
      .slice(0, limit || 3)
      .map((item) => `${item.count} 张 ${item.value} 元`);
    if (items.length > (limit || 3)) parts.push('等');
    return parts.join(' + ');
  }

  register({
    id: 'savings-jar',
    name: '存钱罐',
    summary: '把存款变成看得见的一叠纸币，看着它慢慢变厚。',
    description: '记录每一次存入和取出，自动拆成 100 / 50 / 20 / 10 / 5 / 1 元面额，用一叠叠人民币风格的纸币展示你的存款。可以设置目标、查看进度和存取记录。数据只保存在当前浏览器。',
    icon: icons.piggy,
    accent: '#b98a3d',
    category: 'savings',
    tags: ['存钱', '储蓄', '目标', '可视化'],

    mount(container, ctx) {
      const Store = ctx.store;
      let state = normalizeState(Store.get(STORAGE_KEY, null));

      [100, 50, 20, 10, 5, 1].forEach((value) => {
        const preload = new Image();
        preload.src = `assets/rmb/${value}.webp`;
      });

      container.innerHTML = `
        <div class="savings-tool">
          <div class="savings-layout">
            <section class="savings-vault" aria-label="存款可视化">
              <div class="savings-vault__rings" aria-hidden="true"></div>
              <header class="savings-vault__head">
                <div>
                  <p class="eyebrow">SAVINGS VAULT</p>
                  <p class="savings-vault__label">我的存款</p>
                </div>
                <span class="savings-badge" id="savings-badge" hidden>${icons.sparkles}<span>目标达成</span></span>
              </header>

              <div class="savings-vault__hero">
                <div class="savings-vault__summary">
                  <div class="savings-total" aria-live="polite">
                    <span>¥</span><strong id="savings-total">0</strong>
                  </div>
                  <p class="savings-vault__sub" id="savings-sub">罐子还是空的，第一笔不需要很多。</p>

                  <div class="savings-vault__goal">
                    <div class="savings-vault__goal-top">
                      <span id="savings-goal-label">目标 ¥5,000</span>
                      <span id="savings-goal-percent">0%</span>
                    </div>
                    <div class="savings-progress"><span id="savings-goal-fill"></span></div>
                    <p id="savings-goal-remaining">还差 ¥5,000</p>
                  </div>
                </div>

                <div class="savings-cash-pile" id="savings-cash-pile" aria-hidden="true"></div>
              </div>

              <div class="savings-denoms" id="savings-denoms"></div>

              <footer class="savings-vault__foot">
                <span id="savings-composition">纸币 0 张</span>
                <a class="savings-source" href="https://www.cbpm.cn/cn/rmbpic/dwtnesw/nffl/qbnf/" target="_blank" rel="noopener" title="人民币图样来源：中国印钞造币">图样来源</a>
                <span id="savings-updated">还没有记录</span>
              </footer>
            </section>

            <aside class="savings-side">
              <section class="workspace-card savings-add-card">
                <div class="workspace-head">
                  <p class="eyebrow">ADD TO JAR</p>
                  <h2 class="workspace-title">放一笔进去</h2>
                  <p class="workspace-desc">金额会自动拆成一张张纸币，散在罐子里。</p>
                </div>
                <form id="savings-form" autocomplete="off">
                  <label class="savings-amount-field">
                    <span>¥</span>
                    <input id="savings-amount" type="number" min="1" max="99999999" step="1" inputmode="numeric" placeholder="210" aria-label="金额">
                  </label>
                  <div class="savings-quick" id="savings-quick">
                    ${[10, 50, 100, 200, 500].map((amount) => `<button type="button" data-savings-quick="${amount}">${amount}</button>`).join('')}
                  </div>
                  <input class="input savings-note" id="savings-note" type="text" maxlength="30" placeholder="备注（可选），比如：旅行基金" aria-label="备注">
                  <div class="savings-form__actions">
                    <button class="btn btn--primary" type="submit">${icons.plus}<span>存入</span></button>
                    <button class="btn btn--ghost" type="button" id="savings-withdraw">${icons.minus}<span>取出</span></button>
                  </div>
                  <p class="savings-form__hint">按 100 / 50 / 20 / 10 / 5 / 1 元自动拆分</p>
                </form>
              </section>

              <section class="workspace-card savings-goal-card">
                <div class="savings-goal__head">
                  <div>
                    <p class="eyebrow">GOAL</p>
                    <h2 class="workspace-title">存钱目标</h2>
                  </div>
                  <button class="text-link" type="button" id="savings-goal-edit">调整</button>
                </div>
                <div class="savings-goal-ring" id="savings-goal-ring" style="--p:0%">
                  <div class="savings-goal-ring__inner">
                    <strong id="savings-ring-percent">0%</strong>
                    <span>完成</span>
                  </div>
                </div>
                <p class="savings-goal__summary" id="savings-ring-summary">还差 ¥5,000</p>
                <form class="savings-goal-form" id="savings-goal-form" hidden>
                  <label>
                    <span>新的目标金额</span>
                    <input class="input" id="savings-goal-input" type="number" min="1" max="99999999" step="1" inputmode="numeric">
                  </label>
                  <div>
                    <button class="btn btn--primary btn--sm" type="submit">保存</button>
                    <button class="btn btn--ghost btn--sm" type="button" id="savings-goal-cancel">取消</button>
                  </div>
                </form>
                <p class="savings-goal__note">目标不必很大，能看见进度就好。</p>
              </section>
            </aside>
          </div>

          <section class="workspace-card savings-history">
            <div class="savings-history__head">
              <div>
                <p class="eyebrow">JOURNAL</p>
                <h2 class="workspace-title">存钱记录</h2>
              </div>
              <button class="text-link" type="button" id="savings-undo" hidden>撤销上一笔</button>
            </div>
            <div class="savings-log-list" id="savings-history"></div>
          </section>
        </div>
      `;

      const refs = {
        total: container.querySelector('#savings-total'),
        sub: container.querySelector('#savings-sub'),
        badge: container.querySelector('#savings-badge'),
        goalLabel: container.querySelector('#savings-goal-label'),
        goalPercent: container.querySelector('#savings-goal-percent'),
        goalFill: container.querySelector('#savings-goal-fill'),
        goalRemaining: container.querySelector('#savings-goal-remaining'),
        cashPile: container.querySelector('#savings-cash-pile'),
        denoms: container.querySelector('#savings-denoms'),
        composition: container.querySelector('#savings-composition'),
        updated: container.querySelector('#savings-updated'),
        form: container.querySelector('#savings-form'),
        amount: container.querySelector('#savings-amount'),
        note: container.querySelector('#savings-note'),
        withdraw: container.querySelector('#savings-withdraw'),
        quick: container.querySelector('#savings-quick'),
        goalRing: container.querySelector('#savings-goal-ring'),
        ringPercent: container.querySelector('#savings-ring-percent'),
        ringSummary: container.querySelector('#savings-ring-summary'),
        goalEdit: container.querySelector('#savings-goal-edit'),
        goalForm: container.querySelector('#savings-goal-form'),
        goalInput: container.querySelector('#savings-goal-input'),
        goalCancel: container.querySelector('#savings-goal-cancel'),
        history: container.querySelector('#savings-history'),
        undo: container.querySelector('#savings-undo')
      };

      function save() {
        state.updatedAt = Date.now();
        Store.set(STORAGE_KEY, state);
      }

      function percentOfGoal() {
        if (!state.goal) return 0;
        return Math.min(100, (state.balance / state.goal) * 100);
      }

      function renderGoal() {
        const percent = percentOfGoal();
        const rounded = Math.round(percent);
        refs.goalLabel.textContent = `目标 ¥${formatMoney(state.goal)}`;
        refs.goalPercent.textContent = `${rounded}%`;
        refs.goalFill.style.width = `${percent}%`;
        refs.goalRing.style.setProperty('--p', `${percent}%`);
        refs.ringPercent.textContent = `${rounded}%`;
        refs.badge.hidden = state.balance < state.goal;

        if (state.balance >= state.goal) {
          refs.goalRemaining.textContent = `已超过目标 ¥${formatMoney(state.balance - state.goal)}`;
          refs.ringSummary.textContent = '目标已完成，真不错。';
        } else {
          refs.goalRemaining.textContent = `还差 ¥${formatMoney(state.goal - state.balance)}`;
          refs.ringSummary.textContent = `还差 ¥${formatMoney(state.goal - state.balance)}`;
        }
      }

      // 把面额拆成一张张真实的纸钞。同一面额有几张就叠几张，
      // 每张都带一点错位和角度，堆出来才像真的现金。
      function buildNoteLayers(items) {
        const layers = [];
        let seed = 0;
        items
          .slice()
          .sort((a, b) => a.value - b.value)
          .forEach((item) => {
            const layout = NOTE_LAYOUT[item.value];
            if (!layout) return;
            const visible = Math.min(item.count, MAX_VISIBLE_NOTES);
            for (let index = 0; index < visible; index += 1) {
              const wobble = JITTER_SEQUENCE[seed % JITTER_SEQUENCE.length] * (layout.jitter || 0);
              seed += 1;
              layers.push({
                value: item.value,
                x: Number((layout.x + layout.dx * index + wobble * 0.55).toFixed(2)),
                y: Number((layout.y + layout.dy * index + wobble * 0.4).toFixed(2)),
                r: Number((layout.r + layout.dr * index + wobble).toFixed(2)),
                z: NOTE_Z[item.value] + index
              });
            }
          });
        return layers;
      }

      function cashNoteHTML(layer) {
        return `<span class="cash-note" style="--x:${layer.x}%;--y:${layer.y}%;--r:${layer.r}deg;--z:${layer.z}">
          <img class="cash-note__image" src="assets/rmb/${layer.value}.webp" alt="" draggable="false" decoding="async">
        </span>`;
      }

      function renderMoney() {
        const items = breakdown(state.balance);
        if (!items.length) {
          refs.cashPile.innerHTML = `
            <div class="savings-empty-money savings-empty-money--pile">
              <span class="savings-empty-money__icon">${icons.piggy}</span>
              <div><strong>还没有纸币</strong><p>存下第一笔，它会在这里散成一叠钱。</p></div>
            </div>`;
          refs.denoms.innerHTML = '';
          return;
        }

        refs.cashPile.innerHTML = buildNoteLayers(items).map(cashNoteHTML).join('');
        refs.denoms.innerHTML = items
          .map(
            (item) => `<span class="savings-denom" style="--swatch:${DENOM_COLORS[item.value]}">
              <i></i><b>${item.value} 元</b><em>×${item.count}</em>
            </span>`
          )
          .join('');
      }

      function renderVault() {
        refs.total.textContent = formatMoney(state.balance);

        if (state.balance === 0) {
          refs.sub.textContent = '罐子还是空的，第一笔不需要很多。';
          refs.composition.textContent = '纸币 0 张';
          refs.updated.textContent = '还没有记录';
        } else {
          const items = breakdown(state.balance);
          const noteCount = items.reduce((sum, item) => sum + item.count, 0);
          refs.sub.textContent = `由 ${noteCount} 张纸币组成。`;
          refs.composition.textContent = `纸币 ${noteCount} 张`;
          const last = state.history[0];
          refs.updated.textContent = last ? `更新于 ${relativeDate(last.at)}` : '刚刚更新';
        }

        renderGoal();
        renderMoney();
      }

      function renderHistory() {
        refs.undo.hidden = state.history.length === 0;
        if (!state.history.length) {
          refs.history.innerHTML = `
            <div class="savings-log-empty">
              <span>${icons.coins}</span>
              <p>还没有存取记录。存下第一笔，这里会留下脚印。</p>
            </div>`;
          return;
        }

        refs.history.innerHTML = state.history
          .map((entry) => {
            const isDeposit = entry.type === 'deposit';
            const label = entry.note || (isDeposit ? '存入' : '取出');
            return `
              <div class="savings-log ${isDeposit ? 'is-deposit' : 'is-withdraw'}">
                <span class="savings-log__icon">${isDeposit ? icons.plus : icons.minus}</span>
                <div class="savings-log__body">
                  <strong>${escapeHtml(label)}</strong>
                  <span>${relativeDate(entry.at)} · ${isDeposit ? '存入' : '取出'}</span>
                </div>
                <span class="savings-log__amount">${isDeposit ? '+' : '-'}¥${formatMoney(entry.amount)}</span>
              </div>`;
          })
          .join('');
      }

      function renderAll() {
        renderVault();
        renderHistory();
        if (!refs.goalForm.hidden) refs.goalInput.value = String(state.goal);
      }

      function amountFromInput() {
        const amount = clampInt(refs.amount.value, 1, MAX_AMOUNT, 0);
        if (!amount) {
          ctx.toast('请输入大于 0 的金额', { type: 'info' });
          refs.amount.focus();
          return null;
        }
        return amount;
      }

      function milestoneMessage(before, after) {
        if (!state.goal) return '';
        const previous = before / state.goal;
        const next = after / state.goal;
        const milestones = [0.25, 0.5, 0.75, 1];
        const hit = milestones
          .slice()
          .reverse()
          .find((milestone) => previous < milestone && next >= milestone);
        if (!hit) return '';
        if (hit === 1) return '目标达成！你做到了，给自己一点掌声。';
        return `存到目标的 ${hit * 100}% 了，继续一点点靠近。`;
      }

      function deposit() {
        const amount = amountFromInput();
        if (amount == null) return;
        if (state.balance + amount > MAX_AMOUNT) {
          ctx.toast('金额太大了，存钱罐装不下', { type: 'error' });
          return;
        }

        const before = state.balance;
        state.balance += amount;
        state.history.unshift({
          id: uid('money'),
          type: 'deposit',
          amount,
          note: refs.note.value.trim().slice(0, 30),
          at: Date.now()
        });
        state.history = state.history.slice(0, 300);
        save();
        refs.amount.value = '';
        refs.note.value = '';
        renderAll();

        const milestone = milestoneMessage(before, state.balance);
        if (milestone) {
          ctx.toast(milestone);
        } else {
          const shape = breakdownText(state.balance, 3);
          ctx.toast(`已存入 ¥${formatMoney(amount)}${shape ? `，现在有 ${shape}` : ''}`);
        }
      }

      function withdraw() {
        const amount = amountFromInput();
        if (amount == null) return;
        if (amount > state.balance) {
          ctx.toast(`当前只有 ¥${formatMoney(state.balance)}，取不了这么多`, { type: 'error' });
          return;
        }

        state.balance -= amount;
        state.history.unshift({
          id: uid('money'),
          type: 'withdraw',
          amount,
          note: refs.note.value.trim().slice(0, 30),
          at: Date.now()
        });
        state.history = state.history.slice(0, 300);
        save();
        refs.amount.value = '';
        refs.note.value = '';
        renderAll();
        ctx.toast(`已取出 ¥${formatMoney(amount)}，现在还剩 ¥${formatMoney(state.balance)}`);
      }

      refs.form.addEventListener('submit', (event) => {
        event.preventDefault();
        deposit();
      });

      refs.withdraw.addEventListener('click', withdraw);

      refs.quick.addEventListener('click', (event) => {
        const button = event.target.closest('[data-savings-quick]');
        if (!button) return;
        refs.amount.value = button.dataset.savingsQuick;
        refs.amount.focus();
      });

      refs.goalEdit.addEventListener('click', () => {
        refs.goalForm.hidden = false;
        refs.goalInput.value = String(state.goal);
        refs.goalInput.focus();
        refs.goalInput.select();
      });

      refs.goalCancel.addEventListener('click', () => {
        refs.goalForm.hidden = true;
      });

      refs.goalForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const goal = clampInt(refs.goalInput.value, 1, MAX_AMOUNT, 0);
        if (!goal) {
          ctx.toast('目标金额需要大于 0', { type: 'info' });
          return;
        }
        state.goal = goal;
        save();
        refs.goalForm.hidden = true;
        renderAll();
        ctx.toast(`目标已更新为 ¥${formatMoney(goal)}`);
      });

      refs.undo.addEventListener('click', () => {
        const last = state.history[0];
        if (!last) return;
        state.balance =
          last.type === 'deposit'
            ? Math.max(0, state.balance - last.amount)
            : Math.min(MAX_AMOUNT, state.balance + last.amount);
        state.history.shift();
        save();
        renderAll();
        ctx.toast('已撤销上一笔');
      });

      renderAll();
    }
  });
})();
