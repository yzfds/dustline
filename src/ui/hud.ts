/**
 * HUD — a DOM overlay, never rendered into WebGL.
 *
 * Text at 270p would be unreadable, so the diegetic look comes from the 3D layer
 * and the UI stays crisp DOM on top. It also keeps the HUD accessible, and costs
 * nothing when values don't change.
 */

import type { Mode } from '@/gameplay/GameMode';

const MODE_LABEL: Record<Mode, string> = {
  flat: '横版 SIDE 2D',
  tilting: '转视角 TILT…',
  oblique: '斜视 OBLIQUE 3D',
  untilt: '回正 FLATTEN…',
};

export class Hud {
  private readonly modeEl: HTMLElement;
  private readonly hpEl: HTMLElement;
  private readonly weaponEl: HTMLElement;
  private readonly enemyEl: HTMLElement;
  private readonly comboEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly helpEl: HTMLElement;
  private readonly deadEl: HTMLElement;
  private readonly damageEl: HTMLElement;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="hud">
        <div class="hud__row hud__row--top">
          <div class="panel panel--title">
            <span class="brand">尘线</span><span class="brand-en">DUSTLINE</span>
            <span class="build">mvp 0.2</span>
          </div>
          <div class="panel panel--mode" data-mode>横版 SIDE 2D</div>
        </div>
        <div class="hud__row hud__row--bottom">
          <div class="panel panel--hp">
            <span class="hp" data-hp></span>
            <span class="combo" data-combo></span>
            <span class="weapon" data-weapon></span>
          </div>
          <div class="panel panel--stat">
            <span data-enemies>敌人 0</span>
            <span class="dim" data-hint>J 攻击 · K 冲刺</span>
          </div>
        </div>
        <div class="help" data-help hidden>
          <h2>操作 / CONTROLS</h2>
          <dl>
            <dt>A D</dt><dd>移动</dd>
            <dt>SPACE</dt><dd>跳跃 · 贴墙时跳 = 蹬墙跳</dd>
            <dt>J / 左键</dt><dd>攻击（武器不同，连段不同）</dd>
            <dt>K / SHIFT</dt><dd>冲刺（空中一次，贴墙刷新）</dd>
            <dt>E</dt><dd>抓钩：靠近发光锚点即可</dd>
            <dt>1 2 3 / Q</dt><dd>换武器（刀 / 重刃 / 手里剑）</dd>
            <dt>R</dt><dd>重开本局</dd>
            <dt>H</dt><dd>显示 / 隐藏本帮助</dd>
          </dl>
          <p class="dim">
            走到中段的蓝色区域，镜头会摆进房间的纵深里——规则不变，只是换了个看的角度。
          </p>
        </div>
        <div class="dead" data-dead hidden><span>你倒下了</span><small>正在重开…</small></div>
        <div class="damage" data-damage></div>
      </div>
    `;
    this.modeEl = root.querySelector('[data-mode]') as HTMLElement;
    this.hpEl = root.querySelector('[data-hp]') as HTMLElement;
    this.weaponEl = root.querySelector('[data-weapon]') as HTMLElement;
    this.enemyEl = root.querySelector('[data-enemies]') as HTMLElement;
    this.comboEl = root.querySelector('[data-combo]') as HTMLElement;
    this.hintEl = root.querySelector('[data-hint]') as HTMLElement;
    this.helpEl = root.querySelector('[data-help]') as HTMLElement;
    this.deadEl = root.querySelector('[data-dead]') as HTMLElement;
    this.damageEl = root.querySelector('[data-damage]') as HTMLElement;
  }

  setMode(mode: Mode): void {
    this.modeEl.textContent = MODE_LABEL[mode];
    this.modeEl.dataset.state = mode;
  }

  setHp(hp: number, maxHp: number): void {
    const full = '◆'.repeat(Math.max(0, hp));
    const empty = '◇'.repeat(Math.max(0, maxHp - hp));
    this.hpEl.innerHTML = `<b>${full}</b>${empty}`;
  }

  setEnemies(count: number): void {
    this.enemyEl.textContent = count > 0 ? `敌人 ${count}` : '区域清空';
    this.enemyEl.dataset.cleared = count === 0 ? 'true' : 'false';
  }

  setWeapon(name: string, nameEn: string): void {
    this.weaponEl.innerHTML = `${name}<small>${nameEn}</small>`;
  }

  setCombo(combo: number): void {
    this.comboEl.textContent = combo > 1 ? `×${combo}` : '';
  }

  flashDamage(): void {
    this.damageEl.classList.remove('is-on');
    // Force a reflow so the animation can restart.
    void this.damageEl.offsetWidth;
    this.damageEl.classList.add('is-on');
  }

  setDead(dead: boolean): void {
    if (dead) this.deadEl.removeAttribute('hidden');
    else this.deadEl.setAttribute('hidden', '');
  }

  toggleHelp(force?: boolean): boolean {
    const next = force ?? this.helpEl.hasAttribute('hidden');
    if (next) {
      this.helpEl.removeAttribute('hidden');
      this.hintEl.textContent = 'H 关闭帮助';
    } else {
      this.helpEl.setAttribute('hidden', '');
      this.hintEl.textContent = 'J 攻击 · K 冲刺';
    }
    return next;
  }
}
