/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SimulationState {
  t: number;
  omega: number;
  psi: number;
  rho: number;
  pEffA: number;
  choice: 'A' | 'B';
  isAlive: boolean;
  history: {
    t: number;
    rho: number;
    omega: number;
    psi: number;
    shift: number;
  }[];
}

export class NuGlobalField {
  constructor(private N: number) {}

  generateSuperposition() {
    // Shocks to the system (quantum fluctuations) - tuned for sustainability
    const a = new Float32Array(this.N).map(() => (Math.random() - 0.5) * 0.4);
    const b = a.map(v => -v); 
    return { shockA: Array.from(a), shockB: Array.from(b) };
  }
}

export enum BrainRegion {
  CORTEX_PF = 'CORTEX_PF',   
  CORTEX_PA = 'CORTEX_PA',   
  THALAMUS = 'THALAMUS',     
  HIPPOCAMPUS = 'HIPPOCAMPUS', 
  CEREBELLUM = 'CEREBELLUM',   
  BRAINSTEM = 'BRAINSTEM',     
  MOTOR = 'MOTOR'            // New: Output for movement
}

export interface WorldObject {
    id: string;
    type: 'food' | 'hazard' | 'neutral';
    x: number;
    y: number;
    color: string;
}

export interface RegionDefinition {
  id: BrainRegion;
  nodes: number[];
  color: string;
}

export interface SensorialInput {
  visual: number;    // 0-1 brightness/complexity
  auditory: number;  // 0-1 volume/pitch
  olfactory: number; // 0-1 chemical intensity
  tactile: number;   // 0-1 pressure
  pain: number;      // 0-1 physical damage signal
  pleasure: number;  // 0-1 reward signal
}

export interface Neurochemistry {
    dopamine: number;     // Motivation/Reward (scales weights)
    serotonin: number;    // Stability/Mood (dampens rho)
    norepinephrine: number; // Arousal (scales brainstem input)
    cortisol: number;     // Stress (randomizes connections)
}

export class SigmaObject {
  public W: number[][];
  private T_window: number[][] = [];
  public stateHistory: number[][] = [];
  public currentState: number[];
  public omegaCrit: number;
  public regions: RegionDefinition[] = [];
  public chemicals: Neurochemistry = {
    dopamine: 0.5,
    serotonin: 0.5,
    norepinephrine: 0.5,
    cortisol: 0.1
  };

  constructor(
    public N: number = 150, // Increased nodes for hierarchy
    private windowT: number = 15
  ) {
    this.regions = this.defineRegions();
    this.W = this.generateBrainSubstrate();
    this.currentState = Array.from({ length: N }, () => (Math.random() - 0.5) * 0.05);

    const avgConnectivity = this.W.reduce((sum, row) => sum + row.filter(w => Math.abs(w) > 0).length, 0) / N;
    this.omegaCrit = Math.log(N) / (avgConnectivity || 1);
    
    for (let i = 0; i < windowT; i++) {
        this.T_window.push(Array.from({ length: N }, () => (Math.random() - 0.5) * 0.01));
    }
    this.stateHistory = [...this.T_window];
  }

  private defineRegions(): RegionDefinition[] {
    const n = this.N;
    return [
      { id: BrainRegion.BRAINSTEM, nodes: Array.from({ length: Math.floor(n * 0.1) }, (_, i) => i), color: '#ef4444' }, 
      { id: BrainRegion.THALAMUS, nodes: Array.from({ length: Math.floor(n * 0.1) }, (_, i) => i + Math.floor(n * 0.1)), color: '#fbbf24' }, 
      { id: BrainRegion.HIPPOCAMPUS, nodes: Array.from({ length: Math.floor(n * 0.1) }, (_, i) => i + Math.floor(n * 0.2)), color: '#3b82f6' }, 
      { id: BrainRegion.CEREBELLUM, nodes: Array.from({ length: Math.floor(n * 0.1) }, (_, i) => i + Math.floor(n * 0.3)), color: '#10b981' }, 
      { id: BrainRegion.CORTEX_PF, nodes: Array.from({ length: Math.floor(n * 0.25) }, (_, i) => i + Math.floor(n * 0.4)), color: '#a855f7' }, 
      { id: BrainRegion.CORTEX_PA, nodes: Array.from({ length: Math.floor(n * 0.25) }, (_, i) => i + Math.floor(n * 0.65)), color: '#e879f9' }, 
      { id: BrainRegion.MOTOR, nodes: Array.from({ length: Math.floor(n * 0.1) }, (_, i) => i + Math.floor(n * 0.9)), color: '#f43f5e' }, 
    ];
  }

  public getMotorOutput(): { dx: number, dy: number } {
    const motorReg = this.regions.find(r => r.id === BrainRegion.MOTOR)!;
    const mid = Math.floor(motorReg.nodes.length / 2);
    
    // Divide motor nodes into horizontal and vertical control
    let dx = 0;
    let dy = 0;
    
    for (let i = 0; i < mid; i++) dx += this.currentState[motorReg.nodes[i]];
    for (let i = mid; i < motorReg.nodes.length; i++) dy += this.currentState[motorReg.nodes[i]];

    // Scale and damp
    return { 
        dx: Math.tanh(dx) * 5, 
        dy: Math.tanh(dy) * 5 
    };
  }

  private generateBrainSubstrate(): number[][] {
    const n = this.N;
    const adj = Array.from({ length: n }, () => new Array(n).fill(0));

    const getReg = (id: BrainRegion) => this.regions.find(r => r.id === id)!;

    // 1. BRAINSTEM: Arousal projections (Strong widespread ascending)
    const stems = getReg(BrainRegion.BRAINSTEM);
    const targets = this.regions.filter(r => r.id !== BrainRegion.BRAINSTEM);
    stems.nodes.forEach(s => {
        targets.forEach(t => {
            if (Math.random() < 0.2) adj[s][t.nodes[Math.floor(Math.random() * t.nodes.length)]] = 2.0;
        });
    });

    // 2. THALAMO-CORTICAL: Dense bilateral loops
    const thalamus = getReg(BrainRegion.THALAMUS);
    const cortex = this.regions.filter(r => r.id.startsWith('CORTEX'));
    thalamus.nodes.forEach(t => {
        cortex.forEach(c => {
            c.nodes.forEach(cn => {
                if (Math.random() < 0.2) {
                    adj[t][cn] = 1.8; // Forward relay
                    adj[cn][t] = 0.8; // Feedback
                }
            });
        });
    });

    // 3. HIPPOCAMPUS: Recurrent Auto-associative (High internal density)
    const hippo = getReg(BrainRegion.HIPPOCAMPUS);
    hippo.nodes.forEach(i => {
        hippo.nodes.forEach(j => {
            if (i !== j && Math.random() < 0.6) adj[i][j] = (Math.random() - 0.2) * 2.5;
        });
    });

    // 4. CEREBELLUM: Crystalline inhibitory output (Stability regulator)
    const cere = getReg(BrainRegion.CEREBELLUM);
    cere.nodes.forEach(c => {
        // Inhibits brainstem or thalamus to prevent over-excitation (ρ control)
        const target = Math.random() < 0.5 ? getReg(BrainRegion.BRAINSTEM) : getReg(BrainRegion.THALAMUS);
        target.nodes.forEach(tn => {
            if (Math.random() < 0.3) adj[c][tn] = -1.5;
        });
    });

    // 5. CORTEX: High-level workspace
    const pfc = getReg(BrainRegion.CORTEX_PF);
    const par = getReg(BrainRegion.CORTEX_PA);
    const motor = getReg(BrainRegion.MOTOR);

    pfc.nodes.forEach(p => {
        par.nodes.forEach(pa => {
            if (Math.random() < 0.15) {
                adj[p][pa] = 1.2;
                adj[pa][p] = 1.2;
            }
        });
        // PFC directly influences MOTOR behavior
        motor.nodes.forEach(m => {
            if (Math.random() < 0.2) adj[p][m] = 1.0;
        });
    });

    // Final normalization targeting rho ~ 0.95
    const maxEig = this.getSpectralRadius(adj);
    const scale = 0.95 / (maxEig || 1);
    return adj.map(row => row.map(v => v * scale));
  }

  private getSpectralRadius(matrix: number[][]): number {
    const n = matrix.length;
    let v = Array.from({ length: n }, () => Math.random());
    let norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    if (norm === 0) return 0;
    v = v.map(x => x / norm);

    let lastNorm = 0;
    for (let i = 0; i < 15; i++) {
      const nextV = new Array(n).fill(0);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          nextV[r] += matrix[r][c] * v[c];
        }
      }
      lastNorm = Math.sqrt(nextV.reduce((s, x) => s + x * x, 0));
      if (lastNorm === 0) return 0;
      v = nextV.map(x => x / lastNorm);
    }
    return lastNorm;
  }

  public calculateOmega() {
    const history = this.stateHistory;
    const current = this.currentState;

    // 1. G (Global Accessibility) - Influenced by Brainstem (Arousal) and PFC (Broadcasting)
    const brainstem = this.regions.find(r => r.id === BrainRegion.BRAINSTEM)!;
    const pfc = this.regions.find(r => r.id === BrainRegion.CORTEX_PF)!;
    
    const arousal = brainstem.nodes.reduce((s, i) => s + Math.abs(current[i]), 0) / brainstem.nodes.length;
    const pfcActive = pfc.nodes.reduce((s, i) => s + Math.abs(current[i]), 0) / pfc.nodes.length;
    const G = (arousal * 0.4) + (pfcActive * 0.6);

    // 2. Φ (Integrated Information) - Thalamo-cortical coherence and Hippocampal consistency
    const hippo = this.regions.find(r => r.id === BrainRegion.HIPPOCAMPUS)!;
    const thalamus = this.regions.find(r => r.id === BrainRegion.THALAMUS)!;
    const pfcNodes = pfc.nodes;

    // Proxy for thalamo-pfc coupling
    const thAvg = thalamus.nodes.reduce((s, i) => s + current[i], 0) / thalamus.nodes.length;
    const pfcAvg = pfcNodes.reduce((s, i) => s + current[i], 0) / pfcNodes.length;
    const coupling = Math.abs(thAvg * pfcAvg);

    // Proxy for memory-driven stability (Hippocampus)
    const hippoStability = hippo.nodes.reduce((s, i) => s + Math.abs(current[i]), 0) / hippo.nodes.length;

    let Phi = 0;
    if (history.length > 3) {
        Phi = Math.min(1.0, (coupling * 40.0) + (hippoStability * 0.2));
    }

    // 3. T (Temporal Window) - Weighted by Hippocampal activity
    // (Informational persistence over the windowT window)

    const omega = Phi * G;
    return { omega, currentState: current };
  }

  public operatorM(state: number[], rawInput: number[], sens: SensorialInput): number[] {
    const nextState = new Array(this.N);
    
    // Neurochemical modulation of activation function and gain
    const arousalScale = 0.8 + this.chemicals.norepinephrine * 0.4;
    const stabilityShift = (this.chemicals.serotonin - 0.5) * 0.1;

    for (let i = 0; i < this.N; i++) {
      let sum = 0;
      for (let j = 0; j < this.N; j++) {
        // Dopamine modulates synaptic gain
        sum += this.W[i][j] * state[j] * (0.9 + this.chemicals.dopamine * 0.2);
      }
      
      // Injecting sensory data into specific regions
      let inputVal = rawInput[i];
      const region = this.regions.find(r => r.nodes.includes(i))?.id;
      
      if (region === BrainRegion.BRAINSTEM) inputVal += sens.pain * 2.0 - sens.pleasure;
      if (region === BrainRegion.THALAMUS) inputVal += (sens.visual + sens.auditory + sens.olfactory + sens.tactile) * 0.5;
      
      nextState[i] = Math.tanh((sum + inputVal) * arousalScale + stabilityShift);
    }
    return nextState;
  }

  public calculatePsiAndRho(externalInput: number[], sens: SensorialInput, maxIter = 25, epsilon = 1e-4) {
    const { omega, currentState } = this.calculateOmega();
    
    let state = currentState.map(v => v * omega);
    
    let converged = false;
    for (let n = 0; n < maxIter; n++) {
      const nextState = this.operatorM(state, externalInput, sens);
      let diff = 0;
      for (let i = 0; i < this.N; i++) {
        diff += Math.pow(nextState[i] - state[i], 2);
      }
      if (Math.sqrt(diff) < epsilon) {
        converged = true;
        state = nextState;
        break;
      }
      state = nextState;
    }

    // Spectral radius rho computation at the attractor
    // J_ij = W_ij * (1 - tanh^2(sum_j W_ij * state_j + input_i))
    // Note: state_i is already tanh(...)
    const tanhDeriv = state.map(v => 1.0 - v * v);
    const J = this.W.map((row, i) => row.map((w, j) => w * tanhDeriv[i]));
    
    let rho = this.getSpectralRadius(J);

    if (!converged) {
        rho = Math.max(rho, 1.1);
    }

    const psiStrength = (omega > this.omegaCrit * 0.4 && converged) ? omega : 0;
    
    return { state, rho, psiStrength, omega };
  }

  public updateHistory(state: number[]) {
    this.T_window.push(state);
    if (this.T_window.length > this.windowT) {
        this.T_window.shift();
    }
    this.stateHistory = [...this.T_window];
    this.currentState = state;
  }
}
