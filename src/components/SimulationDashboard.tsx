/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useMemo } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area 
} from 'recharts';
import { 
  Activity, Brain, Zap, Shield, AlertTriangle, Play, Pause, RefreshCw, Cpu, Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { NuGlobalField, SigmaObject, SimulationState, BrainRegion, SensorialInput, Neurochemistry, WorldObject } from '../logic/LumenLogic';
import * as d3 from 'd3';

// --- Network Visualizer (D3) ---
const NetworkVisualizer: React.FC<{ object: SigmaObject, state: number[] }> = ({ object, state }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const { N, W, regions } = object;

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    const width = 400;
    const height = 400;
    
    // Nodes position (Regional Clustering)
    const nodes = regions.flatMap((reg, regIdx) => {
        const centerAngle = (2 * Math.PI * regIdx) / regions.length;
        const centerX = width / 2 + Math.cos(centerAngle) * 120;
        const centerY = height / 2 + Math.sin(centerAngle) * 120;
        
        return reg.nodes.map((nodeId, i) => ({
            id: nodeId,
            regionId: reg.id,
            color: reg.color,
            x: centerX + Math.cos((2 * Math.PI * i) / reg.nodes.length) * 40,
            y: centerY + Math.sin((2 * Math.PI * i) / reg.nodes.length) * 40,
            val: state[nodeId] || 0
        }));
    });

    // Edges (Inter-regional only to reduce visual noise)
    const links: any[] = [];
    for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
            if (Math.abs(W[i][j]) > 0.15) {
                const nodeA = nodes.find(n => n.id === i);
                const nodeB = nodes.find(n => n.id === j);
                if (nodeA && nodeB && nodeA.regionId !== nodeB.regionId) {
                    links.push({ source: i, target: j, weight: W[i][j] });
                }
            }
        }
    }

    svg.selectAll('*').remove();
    const g = svg.append('g');

    // Draw links
    g.selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('x1', (d: any) => nodes.find(n => n.id === d.source)!.x)
      .attr('y1', (d: any) => nodes.find(n => n.id === d.source)!.y)
      .attr('x2', (d: any) => nodes.find(n => n.id === d.target)!.x)
      .attr('y2', (d: any) => nodes.find(n => n.id === d.target)!.y)
      .attr('stroke', (d: any) => d.weight > 0 ? '#06b6d4' : '#f43f5e')
      .attr('stroke-opacity', 0.15)
      .attr('stroke-width', 0.5);

    // Draw nodes
    g.selectAll('circle')
      .data(nodes)
      .enter()
      .append('circle')
      .attr('cx', (d: any) => d.x)
      .attr('cy', (d: any) => d.y)
      .attr('r', 3)
      .attr('fill', (d: any) => {
        const intensity = Math.min(1, Math.abs(d.val) * 3);
        const baseColor = d3.color(d.color);
        if (baseColor) {
            return baseColor.copy({ opacity: 0.3 + intensity * 0.7 }).formatRgb();
        }
        return d.color;
      });

  }, [W, state, regions]);

  return (
    <div className="relative w-full aspect-square glass rounded-xl overflow-hidden shadow-2xl">
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-1">
        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
            <Cpu className="w-3 h-3" /> Modular Brain Substrate (N={N})
        </span>
        <div className="flex gap-2 flex-wrap max-w-[200px]">
             {regions.map(r => (
                 <span key={r.id} className="text-[8px] font-mono flex items-center gap-1" style={{ color: r.color }}>
                     <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r.color }} /> {r.id}
                 </span>
             ))}
        </div>
      </div>
      <svg ref={svgRef} viewBox="0 0 400 400" className="w-full h-full" />
    </div>
  );
};

// --- World Visualizer (Canvas) ---
const WorldVisualizer: React.FC<{ 
    agentPos: { x: number, y: number }, 
    objects: WorldObject[],
    isAlive: boolean
}> = ({ agentPos, objects, isAlive }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Clear
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Grid
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1;
        for(let i=0; i<canvas.width; i+=40) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, canvas.height);
            ctx.stroke();
        }
        for(let i=0; i<canvas.height; i+=40) {
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(canvas.width, i);
            ctx.stroke();
        }

        // Draw Objects
        objects.forEach(obj => {
            ctx.shadowBlur = 10;
            ctx.shadowColor = obj.color;
            ctx.fillStyle = obj.color;
            
            if (obj.type === 'food') {
                ctx.beginPath();
                ctx.arc(obj.x, obj.y, 6, 0, Math.PI * 2);
                ctx.fill();
            } else if (obj.type === 'hazard') {
                ctx.beginPath();
                ctx.moveTo(obj.x - 8, obj.y + 8);
                ctx.lineTo(obj.x + 8, obj.y + 8);
                ctx.lineTo(obj.x, obj.y - 8);
                ctx.closePath();
                ctx.fill();
            }
        });

        // Draw Agent
        ctx.shadowBlur = 15;
        ctx.shadowColor = isAlive ? '#06b6d4' : '#ef4444';
        ctx.fillStyle = isAlive ? '#06b6d4' : '#ef4444';
        ctx.beginPath();
        ctx.rect(agentPos.x - 10, agentPos.y - 10, 20, 20);
        ctx.fill();
        
        // Aura of consciousness if psi > 0? (passed as prop maybe later)
        
        ctx.shadowBlur = 0;
    }, [agentPos, objects, isAlive]);

    return (
        <div className="relative w-full aspect-video glass rounded-xl overflow-hidden shadow-2xl border border-zinc-800">
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-1">
                <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                    <Globe className="w-3 h-3" /> Reality Substrate (World)
                </span>
            </div>
            <canvas 
                ref={canvasRef} 
                width={800} 
                height={450} 
                className="w-full h-full"
            />
        </div>
    );
};

// --- Main Component ---
export const SimulationDashboard: React.FC = () => {
  const [isRunning, setIsRunning] = useState(false);
  const [tick, setTick] = useState(0);
  const agentRef = useRef({ x: 400, y: 225 });
  const objectsRef = useRef<WorldObject[]>([
    { id: '1', type: 'food', x: 200, y: 100, color: '#4ade80' },
    { id: '2', type: 'food', x: 600, y: 300, color: '#4ade80' },
    { id: '3', type: 'hazard', x: 400, y: 100, color: '#f43f5e' },
    { id: '4', type: 'food', x: 100, y: 350, color: '#4ade80' },
  ]);

  const [sensory, setSensory] = useState<SensorialInput>({
    visual: 0.1, auditory: 0.1, olfactory: 0.1, tactile: 0.1, pain: 0, pleasure: 0
  });

  const [simState, setSimState] = useState<SimulationState>({
    t: 0,
    omega: 0,
    psi: 0,
    rho: 0,
    pEffA: 0.5,
    choice: 'A',
    isAlive: true,
    history: []
  });

  const fieldRef = useRef(new NuGlobalField(150));
  const objectRef = useRef(new SigmaObject(150, 15));
  const timerRef = useRef<number | null>(null);

  const reset = () => {
    fieldRef.current = new NuGlobalField(150);
    objectRef.current = new SigmaObject(150, 15);
    agentRef.current = { x: 400, y: 225 };
    objectsRef.current = [
        { id: '1', type: 'food', x: 200, y: 100, color: '#4ade80' },
        { id: '2', type: 'food', x: 600, y: 300, color: '#4ade80' },
        { id: '3', type: 'hazard', x: 400, y: 100, color: '#f43f5e' },
        { id: '4', type: 'food', x: 100, y: 350, color: '#4ade80' },
    ];
    setTick(0);
    setSimState({
      t: 0,
      omega: 0,
      psi: 0,
      rho: 0.95,
      pEffA: 0.5,
      choice: 'A',
      isAlive: true,
      history: []
    });
  };

  const step = () => {
    const field = fieldRef.current;
    const object = objectRef.current;

    // 1. World Physics: Movement based on Brain Motor Output
    const motor = object.getMotorOutput();
    let nextX = agentRef.current.x + motor.dx;
    let nextY = agentRef.current.y + motor.dy;

    // Boundary checks
    nextX = Math.max(20, Math.min(780, nextX));
    nextY = Math.max(20, Math.min(430, nextY));
    agentRef.current = { x: nextX, y: nextY };

    // 2. Sensory Calculations
    let currentPain = 0;
    let currentPleasure = 0;
    let currentVisual = 0;

    const remainingObjects = objectsRef.current.filter(obj => {
        const dist = Math.sqrt((obj.x - nextX)**2 + (obj.y - nextY)**2);
        if (dist < 200) currentVisual += (200 - dist) / 500;
        
        if (dist < 25) {
            if (obj.type === 'food') {
                currentPleasure = 1.0;
                return false; // Consume food
            }
            if (obj.type === 'hazard') {
                currentPain = 1.0;
                return true;
            }
        }
        return true;
    });

    if (remainingObjects.length < 4) {
        remainingObjects.push({
            id: Math.random().toString(),
            type: 'food',
            x: Math.random() * 700 + 50,
            y: Math.random() * 350 + 50,
            color: '#4ade80'
        });
    }
    objectsRef.current = remainingObjects;
    
    const currentSensory = {
        ...sensory,
        visual: Math.min(1, currentVisual),
        pain: currentPain,
        pleasure: currentPleasure,
        tactile: (nextX <= 20 || nextX >= 780 || nextY <= 20 || nextY >= 430) ? 1.0 : 0.1
    };
    setSensory(currentSensory);

    // 3. Brain Processing
    const { shockA, shockB } = field.generateSuperposition();
    
    const futureA = object.calculatePsiAndRho(shockA, currentSensory);
    const futureB = object.calculatePsiAndRho(shockB, currentSensory);

    // K function (Formula 5.1) - increased beta for stronger willpower
    const beta = 55.0;
    const rhoOpt = 0.95; 
    const kA = Math.exp(-beta * Math.max(0, futureA.rho - rhoOpt));
    const kB = Math.exp(-beta * Math.max(0, futureB.rho - rhoOpt));

    const denom = kA * 0.5 + kB * 0.5;
    const pEffA = (kA * 0.5) / (denom || 1e-10);

    const choice = Math.random() < pEffA ? 'A' : 'B';
    const final = choice === 'A' ? futureA : futureB;

    object.updateHistory(final.state);

    // Life-span limits (Formula 4.4 - 4.6) 
    if (final.rho > 1.25 || final.rho < 0.05) {
        setIsRunning(false);
    }

    setSimState(prev => {
        const newHistory = [...prev.history, {
            t: prev.t + 1,
            rho: final.rho,
            omega: final.omega,
            psi: final.psiStrength,
            shift: Math.abs(pEffA - 0.5)
        }].slice(-50);

        return {
            t: prev.t + 1,
            omega: final.omega,
            psi: final.psiStrength,
            rho: final.rho,
            pEffA,
            choice,
            isAlive: final.rho < 1.15 && final.rho > 0.1,
            history: newHistory
        };
    });
    setTick(t => t + 1);
  };

  useEffect(() => {
    if (isRunning) {
        timerRef.current = window.setInterval(step, 100);
    } else {
        if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [isRunning]);

  return (
    <div className="min-h-screen bg-zinc-950 p-6 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* Header */}
      <header className="flex justify-between items-center glass p-6 rounded-2xl">
        <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-cyan-500 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(34,211,238,0.5)]">
                <Brain className="text-zinc-950 w-6 h-6" />
            </div>
            <div>
                <h1 className="text-xl font-bold tracking-tight">PROJECT LUMEN</h1>
                <p className="text-xs font-mono text-zinc-500">EXPERIENTIAL FIELD SIMULATOR V1.0</p>
            </div>
        </div>
        
        <div className="flex items-center gap-4">
            {!simState.isAlive && (
                <div className="flex items-center gap-2 text-rose-500 px-3 py-1 bg-rose-500/10 rounded-full border border-rose-500/20">
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase">Loop Decoherence</span>
                </div>
            )}
            <div className="flex gap-2">
                <button 
                  onClick={() => setIsRunning(!isRunning)}
                  className={`p-2 rounded-lg transition-all ${isRunning ? 'bg-amber-500/20 text-amber-500' : 'bg-cyan-500 text-zinc-950 hover:bg-cyan-400'}`}
                >
                  {isRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
                </button>
                <button 
                  onClick={reset}
                  className="p-2 bg-zinc-800 text-zinc-400 rounded-lg hover:bg-zinc-700 transition"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
            </div>
        </div>
      </header>

      {/* Main Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        
        {/* Left Column: Brain Monitoring & Controls */}
        <div className="lg:col-span-4 flex flex-col gap-6">
            <NetworkVisualizer object={objectRef.current} state={objectRef.current.currentState} />
            
            {/* Neurochemical Modulation */}
            <div className="glass p-6 rounded-2xl flex flex-col gap-4">
                <h3 className="text-xs font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                    <Zap className="w-3 h-3" /> Neurochemistry (Edit)
                </h3>
                <div className="space-y-3">
                  {Object.keys(objectRef.current.chemicals).map((c) => (
                    <div key={c} className="flex flex-col gap-1">
                      <div className="flex justify-between text-[10px] font-mono text-zinc-400">
                        <span className="capitalize">{c}</span>
                        <span>{objectRef.current.chemicals[c as keyof Neurochemistry].toFixed(2)}</span>
                      </div>
                      <input 
                        type="range" min="0" max="1" step="0.01" 
                        defaultValue={objectRef.current.chemicals[c as keyof Neurochemistry]}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          objectRef.current.chemicals[c as keyof Neurochemistry] = val;
                        }}
                        className="w-full accent-purple-500 bg-zinc-800 rounded-lg appearance-none h-1"
                      />
                    </div>
                  ))}
                </div>
            </div>

            {/* Core Metrics */}
            <div className="glass p-6 rounded-2xl flex flex-col gap-4">
                <h3 className="text-xs font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                    <Activity className="w-3 h-3" /> Consciousness State
                </h3>
                <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 bg-zinc-950/50 rounded-xl border border-zinc-800">
                        <p className="text-[10px] text-zinc-500 mb-1">SPECTRAL RADIUS (ρ)</p>
                        <p className={`text-2xl font-mono ${simState.rho > 1.0 ? 'text-rose-500' : simState.rho > 0.9 ? 'text-green-400' : 'text-zinc-400'}`}>
                            {simState.rho.toFixed(4)}
                        </p>
                    </div>
                    <div className="p-4 bg-zinc-950/50 rounded-xl border border-zinc-800">
                        <p className="text-[10px] text-zinc-500 mb-1">CONSCIOUSNESS (Ψ)</p>
                        <p className={`text-2xl font-mono ${simState.psi > 0 ? 'text-magenta-400' : 'text-zinc-500'}`}>
                            {simState.psi.toFixed(4)}
                        </p>
                    </div>
                </div>
            </div>
        </div>

        {/* Right Column: World Simulation & Charts */}
        <div className="lg:col-span-8 flex flex-col gap-6">
            <WorldVisualizer agentPos={agentRef.current} objects={objectsRef.current} isAlive={simState.isAlive} />

            {/* Sensory & Environment Diagnostics */}
            <div className="glass p-6 rounded-2xl flex flex-col gap-4">
                <div className="flex justify-between items-center">
                    <h3 className="text-xs font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                        <Globe className="w-3 h-3" /> Experimental Interaction
                    </h3>
                    <div className="flex gap-4">
                        <span className="text-[10px] font-mono text-cyan-400 flex items-center gap-1">
                            Ω: {simState.omega.toFixed(4)}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                            X: {agentRef.current.x.toFixed(0)} Y: {agentRef.current.y.toFixed(0)}
                        </span>
                    </div>
                </div>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
                  {Object.keys(sensory).map((s) => (
                    <div key={s} className="flex flex-col gap-1">
                      <div className="flex justify-between text-[8px] font-mono text-zinc-500 mb-1 uppercase">
                        <span className="truncate">{s}</span>
                        <span>{sensory[s as keyof SensorialInput].toFixed(1)}</span>
                      </div>
                      <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                        <motion.div 
                          className="h-full bg-cyan-500"
                          animate={{ width: `${sensory[s as keyof SensorialInput] * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
            </div>
        </div>

        {/* Third Row: Charts & Analysis can optionally span full width or stay in grid */}
        <div className="lg:col-span-8 flex flex-col gap-6">
            
            <div className="glass p-6 rounded-2xl flex-1 min-h-[400px] flex flex-col">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xs font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                        <Zap className="w-3 h-3" /> Temporal Evolution
                    </h3>
                    <div className="flex gap-4">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-cyan-500" />
                            <span className="text-[10px] uppercase">Ω Field</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-magenta-500" />
                            <span className="text-[10px] uppercase">Ψ Loop</span>
                        </div>
                    </div>
                </div>
                
                <div className="flex-1 w-full min-h-0 min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minHeight={300}>
                        <AreaChart data={simState.history}>
                            <defs>
                                <linearGradient id="colorOmega" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                                </linearGradient>
                                <linearGradient id="colorPsi" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#d946ef" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#d946ef" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                            <XAxis dataKey="t" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                            <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} domain={[0, 'auto']} />
                            <Tooltip 
                                contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: '8px' }}
                                itemStyle={{ fontSize: '12px' }}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="omega" 
                                stroke="#06b6d4" 
                                fillOpacity={1} 
                                fill="url(#colorOmega)" 
                                strokeWidth={2}
                                isAnimationActive={false}
                            />
                            <Area 
                                type="monotone" 
                                dataKey="psi" 
                                stroke="#d946ef" 
                                fillOpacity={1} 
                                fill="url(#colorPsi)" 
                                strokeWidth={2}
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass p-6 rounded-2xl h-48 flex flex-col">
                    <h3 className="text-xs font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2 mb-4">
                        <Shield className="w-3 h-3" /> Stability (ρ)
                    </h3>
                    <div className="flex-1 min-h-0 min-w-0">
                        <ResponsiveContainer width="100%" height="100%" minHeight={120}>
                            <LineChart data={simState.history}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                                <YAxis stroke="#52525b" fontSize={10} domain={[0, 1.2]} />
                                <Line 
                                    type="step" 
                                    dataKey="rho" 
                                    stroke="#eab308" 
                                    dot={false} 
                                    strokeWidth={1.5}
                                    isAnimationActive={false}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="glass p-6 rounded-2xl h-48 flex flex-col">
                    <h3 className="text-xs font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2 mb-4">
                        <Globe className="w-3 h-3" /> Quantum Will (ΔP)
                    </h3>
                    <div className="flex-1 min-h-0 min-w-0">
                        <ResponsiveContainer width="100%" height="100%" minHeight={120}>
                            <AreaChart data={simState.history}>
                                <Area 
                                    type="basis" 
                                    dataKey="shift" 
                                    stroke="#8b5cf6" 
                                    fill="#8b5cf6" 
                                    fillOpacity={0.2}
                                    isAnimationActive={false}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
      </main>

      {/* Footer / Logs */}
      <footer className="glass p-4 rounded-xl flex items-center justify-between text-[10px] font-mono text-zinc-500">
        <div className="flex gap-6">
            <span>T: {simState.t}</span>
            <span className={simState.choice === 'A' ? 'text-cyan-400' : 'text-magenta-400'}>
                LATEST COLLAPSE: {simState.choice === 'A' ? 'Ψ-Branch-Alpha' : 'Ψ-Branch-Beta'}
            </span>
            <span className={simState.pEffA > 0.6 || simState.pEffA < 0.4 ? 'text-amber-400' : ''}>
                COHERENT SELECTION: {(simState.pEffA * 100).toFixed(1)}% / {((1-simState.pEffA) * 100).toFixed(1)}%
            </span>
        </div>
        <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isRunning ? 'bg-green-500 animate-pulse' : 'bg-zinc-700'}`} />
            <span className="uppercase tracking-widest">System {isRunning ? 'Synchronized' : 'Idle'}</span>
        </div>
      </footer>
    </div>
  );
};
