// Distances on the glass in metres. The driver-side pane shares its cutoff
// with the exterior material so the opening follows the same seal both ways.
export const windowLip=`
 float lip=1.349-windowDrop*.503+.03*localP.z;
 if(localP.x<0.&&localP.z<.12+.242*(localP.y-.883)&&localP.y>lip)discard;`
export const droplets=`
 uniform float rain,clockTime,sweep,idleFor,windowDrop,phaseTime,hasSwept;
 float cleared(vec2 p,vec2 origin,float reach,float maxAngle){
   vec2 d=p-origin;
   float r=length(d);
   float angle=atan(d.y,d.x)-asin(clamp(.055/max(.056,r),0.,1.));
   float a=clamp(angle/maxAngle,0.,1.);
   float coverage=smoothstep(.058,.071,r)*(1.-smoothstep(reach-.002,reach+.007,r))*
         smoothstep(-.012,.025,angle)*(1.-smoothstep(maxAngle,maxAngle+.016,angle));
   // Invert the crank sweep to recover the last time the blade passed this point.
   float outTime=acos(1.-2.*a)*.15915494;
   float age=idleFor+outTime;
   if(phaseTime>0.){
    if(phaseTime>1.-outTime)age=phaseTime-1.+outTime;
    else if(phaseTime>=outTime)age=phaseTime-outTime;
    else age=hasSwept>.5?phaseTime+outTime:5.;
   }
   return coverage*(1.-smoothstep(.0,1.67-.72*rain,age));
 }
 // Highlight, dark meniscus and an intermittent trail on the lower side.
 vec3 bead(vec2 uv,float scale,float density,float dribble){
   vec2 grid=uv*scale;
   float col=speck(vec2(floor(grid.x),22.));
   float slide=clockTime*.67+col*13.;
   grid.y+=dribble*smoothstep(.67,.89,col)*(.94*slide+.85*sin(slide));
   vec2 cell=floor(grid);
   float id=speck(cell);
   float live=smoothstep(.0,.11,density-id);
   vec2 pos=fract(grid)-.5-(vec2(speck(cell+23.),speck(cell-11.))-.5)*.57;
   float size=.066+.104*speck(cell.yx-55.);
   pos.y*=.88-.18*col;pos.x*=1.+pos.y*.91;
   vec2 d=pos/size;
   float r=length(d);
   float aa=clamp(.37*length(fwidth(grid))/size,.15,.93);
   float edge=1.-smoothstep(1.-aa,1.+aa,r);
   float glint=1.-smoothstep(.09,.32+aa*.65,length(d-vec2(-.21,-.51)));
   float rim=smoothstep(.48,.97,r)*(.56+.38*d.y);
   return live*edge*vec3(glint+.15*rim,clamp(.4+.37*d.y+.49*rim,0.,1.),1.);
 }
 vec3 waterFilm(vec2 uv,bool screen){
   float wet=rain;
   if(screen){
    float k=clamp((localP.y-.856)*2.,0.,1.);
    float x=localP.x/(.758-.161*k+.032*sin(3.14159*k));
    uv=vec2(localP.x,(localP.y-.856+.023*x*x)*.565+(localP.z+1.145-.186*x*x)*.824);
    float mask=max(cleared(uv,vec2(-.322,.011),.545,2.081),cleared(uv,vec2(.141,.009),.505,1.975));
    wet*=1.-.99*mask;
   }
   return bead(uv,42.,wet*.71,.96)+bead(uv+2.71,83.,wet*.59,.0)*.62+bead(uv+5.14,124.,wet*.39,.0)*.33;
 }`
