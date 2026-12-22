// 조교봇의 두뇌: 플레이어가 다음에 어느 칸으로 갈지 맞히는 작은 신경망
// 입력 23개 → 은닉 뉴런 16개(ReLU) → 출력 3개(소프트맥스: 왼쪽, 가운데, 오른쪽)
// 외부 서버나 API 없이 브라우저 안에서 학습한다.
(function (root) {
  const IN = 23, HID = 16, OUT = 3;
  const SIZE = HID * IN + HID + OUT * HID + OUT;   // 파라미터 개수
  const B1 = HID * IN, W2 = B1 + HID, B2 = W2 + OUT * HID;
  const MEMORY = 200;                              // 기억하는 최근 선택 개수

  class Brain {
    constructor(saved, random = Math.random) {
      this.random = random;
      this.p = new Float64Array(SIZE);             // 가중치
      this.m = new Float64Array(SIZE);             // Adam 최적화에 쓰는 값
      this.v = new Float64Array(SIZE);
      this.t = 0;
      this.samples = [];
      if (saved && Array.isArray(saved.p) && saved.p.length === SIZE && saved.p.every(Number.isFinite)) {
        this.p.set(saved.p);
        const ok = s => s && Array.isArray(s.x) && s.x.length === IN && [0, 1, 2].includes(s.y);
        this.samples = (saved.samples || []).filter(ok).slice(-MEMORY);
      } else {
        // He 초기화. 출력층은 아주 작게 시작해서 처음에는 세 칸을 거의 똑같이 본다
        const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
        for (let i = 0; i < B1; i++) this.p[i] = normal() * Math.sqrt(2 / IN);
        for (let i = W2; i < B2; i++) this.p[i] = normal() * 0.05;
      }
    }

    // 게임 상황을 0과 1로 된 숫자 23개로 바꾼다
    static encode({ lane, blocked, coin, past, lastTraps, lastCaught }) {
      const x = new Array(IN).fill(0);
      x[lane] = 1;                                 // 지금 서 있는 칸
      if (blocked >= 0) x[3 + blocked] = 1;        // 다음 줄에서 막힌 칸
      if (coin >= 0) x[6 + coin] = 1;              // 다음 줄에서 A+가 있는 칸
      past.slice(-3).reverse().forEach((l, i) => { x[9 + i * 3 + l] = 1; });  // 최근 선택 3번
      lastTraps.forEach(l => { x[18 + l] = 1; });  // 직전에 도장이 찍힌 칸
      x[21] = lastCaught ? 1 : 0;                  // 직전에 예측당했는지
      x[22] = coin < 0 ? 1 : 0;                    // A+가 없는 줄인지
      return x;
    }

    // 순전파: 칸별 확률을 계산한다
    forward(x) {
      const p = this.p, h = new Float64Array(HID), z = [0, 0, 0];
      for (let j = 0; j < HID; j++) {
        let s = p[B1 + j];
        for (let i = 0; i < IN; i++) if (x[i]) s += p[j * IN + i] * x[i];
        h[j] = s > 0 ? s : 0;
      }
      for (let k = 0; k < OUT; k++) {
        z[k] = p[B2 + k];
        for (let j = 0; j < HID; j++) z[k] += p[W2 + k * HID + j] * h[j];
      }
      const top = Math.max(...z), e = z.map(v => Math.exp(v - top)), sum = e[0] + e[1] + e[2];
      return { h, probs: e.map(v => v / sum) };
    }

    predict(x) { return this.forward(x).probs; }

    // 실제로 고른 칸(y)을 보고 가중치를 고친다: 순전파 → 손실 → 역전파 → Adam
    learn(x, y, steps = 12, batch = 12) {
      this.samples.push({ x, y });
      if (this.samples.length > MEMORY) this.samples.shift();
      const n = this.samples.length, g = new Float64Array(SIZE), p = this.p;
      for (let s = 0; s < steps; s++) {
        g.fill(0);
        for (let b = 0; b < batch; b++) {
          // 절반은 최근 20개에서 뽑아서, 습관이 바뀌면 빨리 따라간다
          const span = b % 2 ? Math.min(20, n) : n;
          const d = this.samples[n - 1 - Math.floor(this.random() * span)];
          const { h, probs } = this.forward(d.x);
          // 정답을 1이 아니라 0.9로 두면(라벨 스무딩) 적은 데이터로 100% 확신하는 일이 준다
          const err = probs.map((q, k) => (q - (k === d.y ? 0.9 : 0.05)) / batch);
          for (let k = 0; k < OUT; k++) {
            g[B2 + k] += err[k];
            for (let j = 0; j < HID; j++) g[W2 + k * HID + j] += err[k] * h[j];
          }
          for (let j = 0; j < HID; j++) {
            if (h[j] <= 0) continue;
            let back = 0;
            for (let k = 0; k < OUT; k++) back += err[k] * p[W2 + k * HID + j];
            g[B1 + j] += back;
            for (let i = 0; i < IN; i++) if (d.x[i]) g[j * IN + i] += back * d.x[i];
          }
        }
        this.t++;
        const c1 = 1 - Math.pow(0.9, this.t), c2 = 1 - Math.pow(0.999, this.t);
        for (let i = 0; i < SIZE; i++) {
          const gi = g[i] + 0.03 * p[i];          // L2 규제: 과적합과 지나친 확신 줄이기
          this.m[i] = 0.9 * this.m[i] + 0.1 * gi;
          this.v[i] = 0.999 * this.v[i] + 0.001 * gi * gi;
          p[i] -= 0.004 * (this.m[i] / c1) / (Math.sqrt(this.v[i] / c2) + 1e-8);
        }
      }
    }

    toJSON() { return { p: Array.from(this.p, v => +v.toFixed(5)), samples: this.samples }; }
  }

  Brain.PARAMS = SIZE;
  root.Brain = Brain;
  if (typeof module !== "undefined") module.exports = Brain;
})(typeof window !== "undefined" ? window : globalThis);
