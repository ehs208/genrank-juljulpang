import { candy } from './art.mjs'

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export function animate(node,frames,ms,delay=0) {
  if (!reduce() && node?.animate) return node.animate(frames, { duration:ms,delay,easing:'cubic-bezier(.18,.76,.27,1)' })
}

// The canvas stays idle between touches. A short ballistic burst and a ring share one clock.
export function effects(canvas) {
  const ctx = canvas.getContext('2d')
  const particles = []
  let raf = 0, width = 0, height = 0
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    width = innerWidth
    height = innerHeight
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx.setTransform(ratio,0,0,ratio,0,0)
  }
  function tick(now) {
    // Clear the entire old surface even if the device rotated between frames.
    ctx.clearRect(0,0,width,height)
    if (width !== innerWidth || height !== innerHeight || motion.matches) particles.length = 0
    for (let i = particles.length-1; i >= 0; i--) {
      const p = particles[i], a = (now - p.born) / p.life
      if (a >= 1) { particles.splice(i,1); continue }
      if (a < 0) continue
      const t = a * p.life / 1000
      ctx.save()
      ctx.globalAlpha = 1 - a ** 2
      ctx.translate(p.x + p.vx * t, p.y + p.vy * t + p.gravity * t * t)
      ctx.rotate(p.spin * t)
      ctx.fillStyle = p.color
      if (p.kind === 0) {
        ctx.beginPath()
        ctx.arc(0,0,15 + 64 * Math.sqrt(a),0,Math.PI*2)
        ctx.lineWidth = 6 * (1-a)
        ctx.strokeStyle = p.color
        ctx.stroke()
      } else if (p.kind === 1) {
        ctx.fillRect(-p.r/2,-p.r,p.r,p.r*2*Math.cos(p.spin*t))
      } else if (p.kind === 2) {
        ctx.beginPath()
        for (let j=0;j<8;j++) {
          const r = (j%2 ? 0.38 : 1) * p.r * (1-a)
          ctx.lineTo(Math.cos(j*Math.PI/4)*r,Math.sin(j*Math.PI/4)*r)
        }
        ctx.fill()
      } else {
        const r = p.r * (1-a)
        ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.fill()
        ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(-r*.3,-r*.3,r*.3,0,Math.PI*2); ctx.fill()
      }
      ctx.restore()
    }
    raf = particles.length ? requestAnimationFrame(tick) : 0
  }
  function burst(node, index, finale = false) {
    if (!ctx || !node || reduce()) return
    if (!raf) resize()
    const box = node.getBoundingClientRect()
    const born = performance.now()
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    const colors = candy[index % candy.length]
    if (!finale) particles.push({ kind:0,x,y,born,life:255,r:0,spin:0,color:'#fffcce',vx:0,vy:0,gravity:0 })
    const count = finale ? 98 : 16
    for (let i=0;i<count;i++) {
      const theta = Math.random() * Math.PI * 2
      const speed = (finale ? 420 : 120) * (1 + Math.random())
      particles.push({
        x:finale ? x + (i%2-.5) * box.width : x, y,
        born:born + Math.random() * (finale ? 180 : 42),
        kind:finale ? 1 : i%2+2,
        color:finale ? candy[i%9][2] : [colors[1],colors[2],'#fff5a1','#fff'][i%4],
        vx:finale ? (i%2 ? -1 : 1) * Math.random() * Math.min(78,box.width*.21) : Math.cos(theta)*speed,
        vy:finale ? -speed : Math.sin(theta)*speed-76, gravity:finale ? 760 : 405,
        spin:(Math.random()-.5)*22, life:(finale?930:340)+Math.random()*175,
        r:5+Math.random()*8
      })
    }
    if (particles.length > 360) particles.splice(0,particles.length-360)
    if (!raf) raf = requestAnimationFrame(tick)
  }
  burst.clear=()=>{
    if (raf) cancelAnimationFrame(raf)
    raf=0
    particles.length=0
    ctx.clearRect(0,0,width,height)
  }
  return burst
}
