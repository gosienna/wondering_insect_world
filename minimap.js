// A fixed projection keeps the map stable as the camera rolls around the trunk.
function treeProjection(paths,top){
 const c=Math.cos(-.39),s=Math.sin(-.39)
 const horizontal=(x,z)=>c*x-s*z
 const vertical=(x,y,z)=>top?s*x+c*z:-y
 let left=Infinity,right=-Infinity,high=Infinity,low=-Infinity
 for(const path of paths)for(const [x,y,z,r] of path){
  const u=horizontal(x,z),v=vertical(x,y,z)
  left=Math.min(left,u-r);right=Math.max(right,u+r)
  high=Math.min(high,v-r);low=Math.max(low,v+r)
 }
 const scale=Math.min(164/(right-left),146/(low-high))
 function project(x,y,z){
  return [96+(horizontal(x,z)-(left+right)/2)*scale,
          87+(vertical(x,y,z)-(high+low)/2)*scale]
 }
 return {project,scale}
}

function createTreeMap(paths){
 const button=document.getElementById('tree-map')
 const height=document.getElementById('map-height')
 const marker=document.getElementById('map-marker')
 const canvas=document.getElementById('map-art')
 const ctx=canvas.getContext('2d')
 ctx.scale(3,3)
 let top=false,project
 function draw(){
  const view=treeProjection(paths,top)
  project=view.project
  ctx.clearRect(0,0,192,174)
  ctx.lineCap='round'
  // Stipple the crown around the real limb tips, leaving the trunk visible.
  for(const path of paths){
   const end=path[path.length-1]
   if(end[1]<0)continue
   const [u,v]=project(...end)
   for(let i=0;i<14;i++){
    const a=i*2.4+end[1],r=Math.sqrt(i)*2.8
    ctx.fillStyle=i%3?'#9cbf7226':'#bed99530'
    ctx.beginPath()
    ctx.ellipse(u+Math.cos(a)*r,v+Math.sin(a)*r,5,3,a,0,Math.PI*2)
    ctx.fill()
   }
  }
  for(const path of paths){
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    ctx.strokeStyle=a[3]>20?'#ddd5ad':'#c8d6a8bd'
    ctx.lineWidth=Math.max(.85,(a[3]+b[3])*view.scale)
    ctx.beginPath()
    ctx.moveTo(...project(...a))
    ctx.lineTo(...project(...b))
    ctx.stroke()
   }
  }
  document.getElementById('map-view').textContent=top?'TOP VIEW':'SIDE VIEW'
  button.title=top?'Show side view':'Show top view'
 }
 button.onpointerdown=e=>e.stopPropagation()
 button.onclick=()=>{top=!top;draw();button.blur()}
 draw()
 return ({x,y,z})=>{
  const [u,v]=project(x,y,z)
  marker.style.left=u/192*100+'%'
  marker.style.top=v/174*100+'%'
  const text=(y/40).toFixed(2)+' m'
  if(height.textContent!==text)height.textContent=text
 }
}
if(typeof module!=='undefined')module.exports=treeProjection
