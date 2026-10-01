// A whole route uses one tween, avoiding a new promise/tween at every square.
export function routeDuration(points){return Math.min(1200,Math.max(160,(points.length-1)*85));}
export function animateRoute(scene,object,points){
  if(points.length<2||!object.active)return Promise.resolve();
  const lengths=points.slice(1).map((p,i)=>Math.max(1,Math.hypot(p[0]-points[i][0],p[1]-points[i][1])));
  const total=lengths.reduce((a,b)=>a+b,0);
  return new Promise(resolve=>{
    let finished=false,tween;
    const done=()=>{if(finished)return;finished=true;object.off('destroy',cancel);resolve();};
    const cancel=()=>{tween?.stop();done();};object.once('destroy',cancel);
    tween=scene.tweens.addCounter({from:0,to:total,duration:routeDuration(points),ease:'Linear',onUpdate:value=>{
      if(!object.active)return;
      let distance=value.getValue(),i=0;
      while(i<lengths.length-1&&distance>lengths[i])distance-=lengths[i++];
      const t=Math.min(1,distance/lengths[i]),a=points[i],b=points[i+1];object.setPosition(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);
    },onComplete:done,onStop:done});
  });
}
