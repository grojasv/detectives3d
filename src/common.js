export const pick = arr => arr[Math.floor(Math.random()*arr.length)];
export function shuffle(a) {
  for (let i=a.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
const ram = new Map();
export const store = {
  get(key,fallback) {
    if(ram.has(key)) return ram.get(key);
    if(typeof window==='undefined')return fallback;
    try { return JSON.parse(localStorage.getItem('d3.'+key)) ?? fallback; } catch { return fallback; }
  },
  set(key,value) {
    ram.set(key,value);
    if(typeof window==='undefined')return;
    try { localStorage.setItem('d3.'+key,JSON.stringify(value)); } catch {}
  }
};
export let muted=store.get('muted',false);
export function toggleMute(){muted=!muted;store.set('muted',muted);if(muted) hush()}
export function hush(){window.speechSynthesis?.cancel()}
export function say(text) {
  if(muted||!window.speechSynthesis||!text) return;
  hush();
  const line=new SpeechSynthesisUtterance(text);
  line.lang='es-ES';
  line.rate=.94;
  speechSynthesis.speak(line);
}
let audio;
export function ding(notes=[660,880]) {
  if(muted||!window.AudioContext) return;
  audio??=new AudioContext();
  if(audio.state==='suspended')audio.resume();
  notes.forEach((f,i)=>{
    const at=audio.currentTime+i*.11,o=audio.createOscillator(),g=audio.createGain();
    o.frequency.value=f;g.gain.setValueAtTime(.07,at);g.gain.exponentialRampToValueAtTime(.0001,at+.45);
    o.connect(g).connect(audio.destination);o.start(at);o.stop(at+.5);
  });
}
