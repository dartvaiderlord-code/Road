"""Generate an original rural grain elevator GLB using Python, NumPy and Pillow.
+Y up. The covered loading doors face +Z. All geometry and textures are local.
"""
from pathlib import Path
import math, io, struct, os, json
from math import sin, cos, pi, tau, sqrt
from collections import defaultdict
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
rng=np.random.default_rng(81471)
u=rng.uniform
def noise(w,h,dx,dy=None):
    if dy is None:dy=dx
    data=rng.normal(size=(max(2,round(h/dy)),max(2,round(w/dx)))).astype('f')
    return np.array(Image.fromarray(data).resize((w,h),Image.Resampling.BICUBIC))
def clip(x):return np.clip(x,0,1)
def mix(a,b,t):
    t=np.asarray(t)[...,None]
    return np.array(a)*(1-t)+np.array(b)*t
def bytes8(a):return np.clip(np.round(a),0,255).astype('uint8')
S=1536
albedo=np.full((S,S,3),104,dtype='uint8')
normal=np.full_like(albedo,[128,128,255]);rough=np.full((S,S),197,dtype='uint8')
rect={}
def atlas(name,x,y,c,r,height):
    h,w=c.shape[:2]
    gy,gx=np.gradient(height)
    g=np.stack([-gx,gy,np.ones_like(gy)],axis=2)
    g/=np.linalg.norm(g,axis=2,keepdims=True)
    sl=np.s_[y:y+h,x:x+w]
    rect[name]=(x+3,y+3,w-6,h-6)
    albedo[sl]=bytes8(c);normal[sl]=bytes8(127.5+g*127.5);rough[sl]=bytes8(r)
def patina(name,x,y,w,h,top,under,amount,corrugation=0,silo=False):
    yy,xx=np.mgrid[:h,:w].astype('f')
    p=noise(w,h,1);a=noise(w,h,99);b=noise(w,h,24);c=noise(w,h,4)
    micro=noise(w,h,2)
    streak=noise(w,h,6,h*.21)+noise(w,h,2,h*.55)*.63
    shade=yy/h
    edge=np.maximum(shade**8,(1-shade)**6)
    run=clip((streak+.5*a-.8)*.8)
    ridge=np.zeros_like(p)
    ton=np.zeros_like(p)
    local=0.;rivets=0.
    if silo:
        # Overlapped courses, staggered joints, rivets and individual oxidation
        # runnels. The phase follows the sheet count around the cylinder.
        row=yy*h**-1*12
        lane=xx/w*6+.5*(np.floor(row)%2)
        d=lane%1;t=row%1
        H=np.minimum(t,1-t);V=np.minimum(d,1-d)
        local=clip(1-H*4)*.43+clip(1-V*12)*.41
        joint=(H<.012)*.8+(V<.006)*.86
        sharp=(abs(t-.022)<.008)*.7+(abs(d-.013)<.006)*.75
        d2=np.minimum(abs((xx%17)-8),abs((yy%14)-7))
        rivets=clip(2.15-np.hypot(abs((xx%17)-8),abs(t-.057)*84))
        rivets+=clip(2.1-np.hypot(abs((yy%14)-7),abs(d-.025)*170))
        ridge=-.87*joint+.5*sharp+rivets*.61
        color=rng.normal(size=(13,8))[np.floor(row).astype(int),np.floor(lane).astype(int)]
        ton+=color*6.6-49*joint+25*sharp-17*rivets
        ton-=clip(1-9*t)*22
        local+=run*clip(1-2*t)*.48
    if corrugation:
        phase=xx*(tau*corrugation/w)
        corr=np.arctan(2.1*np.cos(phase))
        ton+=corr*12.7+np.sin(phase)*5.5
        ridge+=corr*1.14
    wear=clip((a*.45+b*.47+c*.21+p*.168+edge*.76+streak*.32+local-amount)*3.2)
    holes=clip((p+c*.43-1.48)*.86)
    color=mix(top,under,wear)
    color+=((a*6+b*4+c*7+micro*4+p*6)*(1+.85*wear)-holes*16-streak*3+ton)[...,None]
    color+=wear[...,None]*(np.array([16,6,-6])*(b+c*.4)[...,None])
    color-=(run*((1-shade)**1.4+shade**9))[...,None]*np.array([38,48,55])
    color-=edge[...,None]*np.array([24,24,24])
    if silo:
        color*=1-.31*((1-shade)**24)[...,None]
    atlas(name,x,y,color,163+wear*54+p*6,.07*p+.12*c+.11*b-.43*wear-.18*holes+ridge)
patina('silo',0,0,1024,1024,[162,159,145],[111,62,38],1.29,silo=True)
def bricks():
    w=h=504
    b=noise(w,h,16);c=noise(w,h,3);dust=noise(w,h,1)
    yy,xx=np.mgrid[:h,:w].astype('f')
    ry=(yy+noise(w,h,17)*.72+c*.24)/12.6
    rx=(xx+noise(w,h,8)*.91+b*.53)/36+.5*(np.floor(ry)%2)
    i,j=np.floor(rx).astype(int),np.floor(ry).astype(int)
    tone=rng.normal(size=(45,17))[j,i]
    tint=rng.normal(size=(45,17,3))[j,i]
    dist=np.minimum(abs(rx-np.rint(rx))*36,abs(ry-np.rint(ry))*12.6)
    mask=clip((dist-.72+c*.33+dust*.19)*1.6)
    mortar=noise(w,h,60)*13+noise(w,h,5,120)*6
    brick=np.array([139,78,52])+tint*7+(tone*16+b*7+c*7)[...,None]
    erosion=clip((c*.35+dust*.28+b*.38-1.12)*2)
    rgb=mix([168,152,125],brick,mask*(1-erosion))
    rgb+=(mortar+c*6+dust*8-clip((dist-1.0)*2)*clip((1.96-dist)*2)*18)[...,None]
    relief=mask*(.93+tone*.125)+dust*.084+c*.163-erosion*.47
    atlas('brick',1032,0,rgb,211+tone*8+dust*6,relief)
bricks()
patina('plinth',1032,512,504,512,[159,151,131],[95,93,76],1.4)
patina('door',0,1032,504,504,[58,91,93],[121,71,41],1.33,26)
patina('rust',512,1032,504,504,[95,89,79],[113,62,40],.79,11)
patina('roof',1024,1032,512,244,[125,135,132],[107,70,47],1.18,30)
def glazing():
    # A twelve-pane sash with chipped putty, a few blind panes and streaks.
    w,h=248,252
    xx,yy=np.meshgrid(np.arange(w),np.arange(h))
    u=(xx-4)/(w-8);v=(yy-4)/(h-8)
    tx=u*4;ty=v*4
    a=noise(w,h,2);b=noise(w,h,18);c=noise(w,h,1);rain=noise(w,h,1,65)
    mask=clip((np.minimum(abs(tx-np.rint(tx)),abs(ty-np.rint(ty)))-.033)*59)
    panes=rng.normal(size=(6,6))[np.floor(ty).astype(int),np.floor(tx).astype(int)]
    sky=clip(.96-.72*v+panes*.136+b*.03)
    base=mix([26,31,34],[97,118,123],sky)
    base-=clip((u-.29*v-.51)*6)[...,None]*12.
    base+=(c*4+rain*6+a*2)[...,None]
    paint=mix([108,111,99],[111,72,48],clip(c*.62+a*.67+b*.21))
    rgb=mix(paint,base,mask)
    atlas('glass',1024,1284,rgb,209-119*mask+rain*11+a*5,(1-mask)*1.9+b*.02+c*.021)
glazing()
def plaque():
    w,h=256,252
    img=Image.new('RGB',(w,h),'#2d5558');d=ImageDraw.Draw(img)
    ivory='#e0c899';gold='#cc933c'
    d.rectangle((8,8,247,243),outline=ivory,width=3)
    for x,s in [(83,-1),(173,1),(128,0)]:
        def pt(i,j):return (x+i+s*(142-j)*.104,j+(abs(s)*14))
        d.line((pt(-s*19,150),pt(0,39)),gold,5)
        for k in range(5):
            for hand in [-1,1]:
                y=115-16*k
                d.polygon([pt(0,y),pt(4*hand,y-13),pt(18*hand,y-23),pt(16*hand,y-12)],ivory if hand==1 else gold)
        d.polygon([pt(0,47),pt(-6,35),pt(0,19),pt(6,35)],ivory)
    font=ImageFont.truetype(os.getenv('MILL_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'),36)
    d.text((127,200),'З Е Р Н О',anchor='mm',font=font,fill=ivory)
    a=noise(w,h,2);b=noise(w,h,1);c=noise(w,h,34)
    speck=clip((a*.83+b*.3+c*.3-1.6)*2)
    rgb=mix(np.array(img),[102,71,45],speck)+(b*4+c*8)[...,None]
    atlas('sign',1280,1284,rgb,142+speck*48,b*.025-.23*speck)
plaque()
# Geometry in world metres. Small painted railings share untextured
# vertex-coloured geometry, avoiding texture changes for every pipe.
spec={
 'silo':('Riveted galvanized sheet',.92,.49),
 'masonry':('Old fired clay and mortar',1.,.006),
 'stone':('Coarse concrete',1.,.02),
 'metal':('Oxidised corrugated steel',.95,.36),
 'glass':('Workshop glazing',.81,.32),
 'frame':('Painted girders',.66,.47),
 'edge':('Concrete edges',.92,.022),
}
category={'silo':'silo','brick':'masonry','plinth':'stone','glass':'glass','rust':'metal','sign':'metal','roof':'metal','door':'metal','frame':'frame','edge':'edge'}
batches=defaultdict(lambda:[[],[],[],[],[],[]])
X,Y,Z=np.eye(3);O=np.zeros(3)
def vec(*a):return np.array(a,float)
def unit(v):return v/max(float(np.linalg.norm(v)),1e-8)
def rgb(code):
    if isinstance(code,str):
        return np.array([int(code[i:i+2],16)/255 for i in [0,2,4]])**2.2
    return np.asarray(code)*np.ones(3)
iron=rgb('5f5750');orange=rgb('9e5936');bolt=rgb('403d36');mint=rgb('54767a')
chalk=rgb('bbb09c');cream=rgb('e2d5b9');grey=rgb('857e70')
def coord(m,uv):
    r=rect[m]
    return (np.asarray(uv)*np.asarray(r[2:])+np.asarray(r[:2]))/S
def vertex(m,p,n,t,tc,c):
    v,nrm,tan,tex,col,idx=batches[category[m]]
    v.append(p);nrm.append(n)
    if m in rect:
        tex.append(tc);tan.append(t)
    col.append(c)
def polygon(m,points,tone=1.,uv=None,shades=None):
    v,nrm,tan,tex,col,idx=batches[category[m]]
    p=np.asarray(points);num=len(p)
    ab=p[1]-p[0];bc=p[2]-p[1]
    normal=unit(np.cross(ab,bc))
    base=len(v)
    if m in rect:
        tc=coord(m,[(0,1),(1,1),(1,0),(0,0)][:num] if uv is None else uv)
        d1,d2=np.diff(tc[:3],axis=0)
        det=d1[0]*d2[1]-d1[1]*d2[0]
        tang=unit((d2[1]*ab-d1[1]*bc)/det) if abs(det)>1e-10 else unit(ab)
        sign=1 if det>0 else -1
        tan.extend([[*tang,sign]]*num);tex.extend(tc)
    v.extend(p);nrm.extend([normal]*num)
    c=rgb(tone)
    col.extend([c*q for q in shades] if shades is not None else [c]*num)
    for i in range(1,num-1):idx.extend([base,base+i,base+i+1])
def plane(m,p,a,b,tone=1.,uv=None,shades=None):
    polygon(m,[p-a-b,p+a-b,p+a+b,p-a+b],tone,uv,shades)
def box(m,p,s,tone=1.,basis=(X,Y,Z),skip='',tile=None):
    a,b,c=[e*q*.5 for e,q in zip(basis,s)]
    for tag,i,j,k,f in [('f',a,b,c,1.),('b',-a,b,-c,1.),('r',-c,b,a,.95),('l',c,b,-a,.95),('t',a,-c,b,1.),('d',a,c,-b,.51)]:
        if tag in skip:continue
        plane(m,p+k,i,j,rgb(tone)*f,tile)
def ring(m,p,e,a,r0,r1,h,tone=1.,sides=10,cap=False,fac=None,offset=0):
    # Shared vertices around rolled sheet and pipe circumferences. V points down.
    b=np.cross(e,a)
    data=batches[category[m]];start=len(data[0]);idx=data[-1]
    tone=rgb(tone)
    for i in range(sides+1):
        frac=i/sides;ang=frac*tau+offset
        out=a*cos(ang)+b*sin(ang)
        tang=-a*sin(ang)+b*cos(ang)
        n=unit(out*h+e*(r0-r1))
        for k,r in enumerate([r0,r1]):
            pt=p+e*h*k+out*r
            uv=coord(m,(frac,1-k)) if m in rect else None
            vertex(m,pt,n,[*tang,-1],uv,tone*(fac(ang,k) if fac else 1))
        if i:
            j=start+2*i
            idx.extend([j-2,j,j+1,j-2,j+1,j-1])
    if cap:
        corners=[a*cos(i*tau/sides+offset)+b*sin(i*tau/sides+offset) for i in range(sides)]
        for k,r in enumerate([r0,r1]):
            pts=[p+e*h*k+d*r for d in corners]
            if not k:pts=pts[::-1]
            uv=[(.5+v@a*.49,.5-v@b*.49) for v in (corners if k else corners[::-1])]
            polygon(m,pts,tone,uv)
def rod(p,q,r,tone=iron,n=6,cap=False):
    e=unit(q-p)
    a=unit(np.cross(e,Z if abs(e[2])<.95 else Y))
    ring('frame',p,e,a,r,r,np.linalg.norm(q-p),tone,n,cap)
def bar(p,q,w,tone=iron,depth=None):
    e=unit(q-p)
    a=unit(np.cross(e,Z if abs(e[2])<.95 else Y));b=np.cross(e,a)
    box('frame',(p+q)*.5,(w,depth or w,np.linalg.norm(q-p)),tone,(a,b,e))
def railing(p,q,count=4,height=1.04):
    for k in range(count+1):
        pt=p+(q-p)*k/count
        rod(pt,pt+Y*height,.028,iron,5)
    for h in [height,height*.53]:rod(p+Y*h,q+Y*h,.027 if h==height else .018,orange if h==height else iron,5)
def ladder(origin,h,along,outside,cage=True):
    for s in (-1,1):
        foot=origin+along*(s*.245)
        rod(foot,foot+Y*(h+.84),.038,iron,6)
        for t in np.arange(.15,h,3.54):rod(foot+Y*t,foot+Y*t-outside*.258,.042,bolt,5)
    for t in np.arange(.216,h,.326):rod(origin+Y*t-along*.248,origin+Y*t+along*.248,.022,grey,5)
    if cage:
        for i in range(4):
            q=pi*i/3
            c=origin+outside*(.216+.431*sin(q))+along*.432*cos(q)
            rod(c+Y*2.35,c+Y*(h+.47),.019,iron,5)
        for t in np.linspace(2.35,h+.41,max(4,round(h/1.82))):
            points=[origin+Y*t+outside*(.216+.431*sin(q))+along*.432*cos(q) for q in np.linspace(0,pi,9)]
            points=[origin+Y*t+along*.247]+points+[origin+Y*t-along*.247]
            for p,q in zip(points,points[1:]):rod(p,q,.022,orange,4)
def masonry(p,ext,ht,tone=.9):
    # UV islands correspond to individual brick courses, about 27 x 9 cm
    # apiece. Contact darkening is strongest by the roof and the footing.
    a,b=ext
    w,d=a*.5,b*.5
    for side,surf,i,depth in [(Z,X,w,d),(-Z,-X,w,d),(X,-Z,d,w),(-X,Z,d,w)]:
        nx=max(1,round(i*2/4.01));ny=max(1,round(ht/3.73))
        for j in range(nx):
            x0,x1=-i+j*2*i/nx,-i+(j+1)*2*i/nx
            for k in range(ny):
                bottom=ht*k/ny;top=ht*(k+1)/ny
                dark=.44 if k==0 else .97
                light=.64 if k==ny-1 else .97
                uv=[(0,1),(1,1),(1,0),(0,0)]
                if (j*7+k*3)%5 in [0,3]:uv=[(1-x,y) for x,y in uv]
                polygon('brick',[p+side*depth+surf*dx+Y*dy for dx,dy in [(x0,bottom),(x1,bottom),(x1,top),(x0,top)]],tone,uv,[dark,dark,light,light])
    plane('plinth',p+Y*ht,X*w,-Z*d,.73)
    if p[1]<.5:box('plinth',p-Y*1.14,(a+.18,3.72,b+.18),.63,skip='d')
    box('edge',p+Y*.736,(a+.225,.094,b+.225),grey,skip='d')
    box('edge',p+Y*(ht-.12),(a+.32,.284,b+.32),chalk*.85)
def window(p,across,out,w,h,old=1.):
    # Sashes are separate from the masonry. The sill and head cast short shadows.
    axis=(across,Y,out)
    plane('frame',p+out*.019,across*(w/2+.065),Y*(h/2+.063),bolt*.49)
    plane('glass',p+out*.042,across*(w/2),Y*(h/2),old,shades=[.79,.79,.92,.92])
    box('edge',p+out*.077-Y*(h*.5+.075),(w+.312,.126,.238),chalk*.74,axis,skip='b')
    box('edge',p+out*.048+Y*(h*.5+.114),(w+.236,.164,.142),grey,axis,skip='b')
    rod(p+out*.065-Y*h*.5,p+out*.065+Y*h*.5,.027,iron,4)
def warehouse():
    # Eleven-metre-wide headhouse with a narrower raised machinery floor.
    base=vec(-11.29,0,-3.15);w,d=9.76,9.95
    masonry(base,(w,d),26.6)
    masonry(base+Y*26.6,(w+.42,d+.42),4.185,.801)
    for n,axis,lenx,dep in [(Z,X,w,d),(-Z,-X,w,d),(-X,Z,d,w),(X,-Z,d,w)]:
        face=base+n*dep*.5
        for s in [-1,1]:
            box('plinth',face+axis*(s*(lenx/2-.217))+n*.071+Y*13.3,(.349,26.6,.19),.73,(axis,Y,n),skip='b')
        for floor in range(2,7):
            h=floor*3.43+1.93
            for j in (-1,0,1):
                if n[0]==1 and h>19:continue
                if j==0 and n[2]>0 and h>17:continue
                window(face+Y*h+axis*(j*2.88),axis,n,1.56,2.38,u(.54,1.09))
        for j in [-1,0,1]:
            window(face+n*.226+Y*28.676+axis*(j*2.84),axis,n,2.21,1.763,u(.8,1.08))
    shelf=base+Y*26.63
    box('plinth',shelf,(10.6,.426,10.8),.9)
    box('edge',shelf-Y*.253,(10.22,.107,10.38),bolt)
    box('roof',base+Y*30.891,(10.711,.321,10.92),.75)
    for s in [-1,1]:
        railing(base+Y*31.039+X*4.912*s-Z*5.053,base+Y*31.039+X*4.912*s+Z*5.053,6)
        railing(base+Y*31.039+Z*5.053*s-X*4.912,base+Y*31.039+Z*5.053*s+X*4.912,6)
    # Grain elevator head, exhaust weatherhoods, control aerial.
    box('roof',base+Y*32.078+X*.886,(4.132,2.162,5.013),.73)
    box('frame',base+Y*33.22+X*.886,(4.516,.18,5.421),iron)
    for i in [-1,1]:
        c=base+X*(2.08+i*2.08)+Y*31.+Z*3.544
        rod(c,c+Y*1.41,.4,grey,12,True)
        ring('rust',c+Y*1.308,Y,Z,.63,.24,.347,.89,12,True)
    p=base-X*3.89+Y*30.94-Z*3.884
    rod(p,p+Y*6.13,.078,grey,7,True)
    for h in [4.1,4.7,5.3]:rod(p+Y*h-X*.7,p+Y*h+X*.7,.022,iron,4)
    for s in [-1,1]:
        rod(p+Y*3.72,p+Y*.161+X*(1.9+s*1.83)+Z*(1.62-s*1.48),.019,iron,4)
    # Original enamel plaque and corners of steel angle.
    p=base+Y*21.572+Z*(d*.5+.142)
    box('frame',p,(3.03,3.53,.125),bolt)
    plane('sign',p+Z*.069,X*1.445,Y*1.7)
    for s in [-1,1]:rod(p+Y*1.815*s-X*1.52,p+Y*1.815*s+X*1.52,.045,grey,5)
warehouse()
# Two rows of aging riveted storage bins with access and vent stacks.
bins=[(x,z) for z in [2.83,-5.823] for x in [-1.74,7.011,15.77]]
def silo(idx,x,z):
    p=vec(x,0,z)
    top=17.536 if idx<3 else 19.33
    rad=4.087
    # AO changes around the circumference where neighbouring tanks nearly meet.
    def shade(angle,k):
        point=p+(X*sin(angle)+Z*cos(angle))*rad
        s=1.
        for cx,cz in bins:
            if x==cx and z==cz:continue
            gap=max(.025,math.hypot(point[0]-cx,point[2]-cz)-rad)
            s*=1-.48*math.exp(-gap/1.683)
        s*=1-.533*math.exp(-max(0.,point[0]+6.12)*.77)
        return (.838+.155*k)*s
    off=[.40,2.716,-1.34,.944,1.844,2.206][idx]
    # The foundation extends three metres below grade for sloping terrain.
    ring('plinth',p-Y*3,Y,Z,rad+.105,rad+.105,4.075,.62,44,False,shade,off)
    ring('edge',p+Y*1.03,Y,Z,rad+.129,rad+.127,.106,grey,44,False,None,off)
    ring('silo',p+Y*1.095,Y,Z,rad,rad,top-1.095,[1.,.839,.941,.88,.764,1][idx],52,False,shade,off)
    for h in [1.209,5.324,top-.69,top-.249]:
        ring('frame',p+Y*h,Y,Z,rad+.044,rad+.046,.079 if h>2 else .153,iron,44,False,None,off)
    ring('frame',p+Y*(top-.238),Y,Z,rad+.086,rad+.265,.236,bolt,44)
    ring('rust',p+Y*(top-.181),Y,Z,rad+.246,rad+.254,.192,.86,44)
    ring('roof',p+Y*top,Y,Z,rad+.258,.71,2.079,.921 if idx%3 else .753,44)
    for q in tau*np.arange(20)/20:
        a=X*sin(q)+Z*cos(q)
        rod(p+Y*top+a*(rad+.267),p+Y*(top+2.097)+a*.712,.0366,iron,4)
    hatch=p+Y*(top+2.042)
    ring('rust',hatch,Y,Z,.773,.762,.606,.8,20,True)
    ring('frame',hatch+Y*.558,Y,Z,.839,.831,.12,iron,20,True)
    for s in [-1,1]:
        vent=p+Y*(top+.602)+Z*(s*2.86)+X*.82
        rod(vent,vent+Y*.786,.236,grey,10,True)
        ring('frame',vent+Y*.704,Y,Z,.37,.103,.207,iron,10,True)
    # Inspection hatch with stiffener, latch, platform and short access.
    if idx<3:
        p0=p+Z*(rad+.018)+Y*2.113-X*1.01
        box('frame',p0,(1.085,1.421,.568),bolt)
        box('door',p0+Z*.263,(.923,1.28,.222),.83)
        for t in [-.427,.427]:
            box('frame',p0+Y*t+Z*.396,(.879,.075,.038),iron)
        rod(p0+X*.216+Z*.413-Y*.135,p0+X*.216+Z*.413+Y*.151,.044,orange)
        box('frame',p0-Y*.812+Z*.465,(1.5,.182,1.28),iron)
        for i in [-1,1]:rod(p0+X*i*.594-Y*1.581,p0+X*i*.594-Y*.896+Z*1.001,.055,bolt)
        railing(p0-Y*.762+Z*1.086-X*.735,p0-Y*.762+Z*1.086+X*.735,2)
        ladder(p0-Y*1.86+Z*.623+X*.762,1.079,Z,X,False)
        if idx in [0,2]:
            ladder(p+Z*(rad+.201),top+.14,X,Z)
            for s in [-1,1]:
                rod(p+Y*top+Z*4.313+X*.245*s,hatch+Z*.776+X*.245*s,.037,iron,5)
            for t in np.linspace(.035,.951,12):
                c=p+Y*(top+.045+t*2.03)+Z*(4.313-3.52*t)
                rod(c-X*.264,c+X*.264,.025,iron,5)
for i,(x,z) in enumerate(bins):silo(i,x,z)
def gallery(z,h,closed):
    a=vec(-6.618,h,z);b=vec(16.968,h,z)
    c=(a+b)*.5;size=b[0]-a[0]
    box('rust',c,(size,.349,2.267),.778)
    if closed:
        for i in range(6):
            p=a+X*(i+.5)*(size/6)+Y*1.247
            box('roof',p,(size/6-.04,2.238,1.989),.88)
            for s in [-1,1]:plane('glass',p+Z*s+Y*.121,X*.939*s,Y*.474,.673)
        box('frame',c+Y*2.391,(size+.224,.198,2.458),iron)
    else:
        for s in [-1,1]:railing(a+Z*s*1.036+Y*.153,b+Z*s*1.036+Y*.153,15)
        rod(a+Y*.626,b+Y*.626,.297,grey,12,True)
        for i in range(12):
            p=a+X*i*2.011+Y*.403
            box('frame',p,(.091,.592,.824),iron)
            rod(p+Y*.224-X*.046,p+Y*.224+X*.046,.359,iron,12)
    for s in [-1,1]:
        off=Z*s*.966
        bar(a+off-Y*1.144,b+off-Y*1.144,.137,bolt)
        bar(a+off-Y*.146,b+off-Y*.146,.154,iron)
        n=22
        for i in range(n):
            pair=a+off+X*size*i/n
            bar(pair-Y*(.153 if i%2 else 1.144),pair+X*size/n-Y*(1.144 if i%2 else .153),.098,iron)
            if closed and i%2==0:
                bar(pair,pair+Y*2.32,.097,iron)
    for x in [-1.74,7.011,15.77]:
        inlet=vec(x,h,z)
        rod(inlet-Y*1.643,inlet,.456,bolt,12)
        for s in [-1,1]:bar(inlet-Y*1.603+X*.369*s,inlet+Z*1.022*s,.148,iron)
gallery(2.83,21.03,False)
gallery(-5.823,22.823,True)
# Support stools and a diagonal distribution spout linking the headhouse.
for x in [-1.74,7.011,15.77]:
    p=vec(x,19.576,2.83)
    for s in [-1,1]:
        q=p+X*s*.64
        rod(q,q+Y*1.371,.077,iron)
    rod(p+Z*.15+Y*1.432,p+X*.65+Z*.95+Y*2.192,.18,orange)
rod(vec(-7.262,25.531,1.285),vec(-3.248,21.604,2.83),.386,iron,12)
for i in range(2):
    bar(vec(-8.+i*1.481,19.624,1.728),vec(-6.079+i*1.581,20.836,2.781),.213,orange)
def annex():
    p=vec(-13.853,0,6.384)
    h=6.282;length=16.48;width=9.51
    masonry(p,(length,width),h,1.077)
    for s in [-1,1]:
        a=p+Y*h+Z*s*(width/2+.427)
        b=p+Y*(h+1.619)
        for i in range(5):
            p1=a+X*(i-2)*3.454
            p2=b+X*(i-2)*3.454
            m=(p1+p2)*.5
            q=(p2-p1)*.5
            plane('roof' if i!=1 else 'rust',m,X*1.73*s,q,.73 if i%2 else .93)
        bar(a-X*8.637,a+X*8.637,.194,iron)
        for side in [-1,1]:bar(a+X*8.58*side,b+X*8.58*side,.174,grey)
    bar(b-X*8.672,b+X*8.672,.193,iron)
    for s in [-1,1]:
        g=p+X*(s*length*.5)+Y*h
        polygon('brick',[g+Z*s*width*.5,g-Z*s*width*.5,g+Y*1.612],.722,[(0,1),(1,1),(.5,.4)])
        for k in range(4):box('frame',g+Y*(.293+.177*k)+X*s*.042,(.119,.126,1.44-k*.143),bolt)
        for k in [-1,0,1]:window(g-Y*2.997+Z*(k*2.57),-Z*s,X*s,1.474,2.426,.88)
    front=p+Z*width*.5
    for i in range(5):
        a=front+X*(i-2)*4.018
        box('plinth',a+Z*.103+Y*3.13,(.386,6.222,.267),.79,skip='b')
        box('edge',a+Z*.151+Y*.494,(.512,1.,.345),grey)
        box('edge',a+Z*.16+Y*5.99,(.511,.476,.353),chalk)
    for i in [-1,1]:
        x=i*4.033
        door=front+X*x+Y*2.044
        box('frame',door+Z*.109,(4.041,4.234,.23),bolt)
        for s in [-1,1]:
            leaf=door+X*(s*.958)+Z*.261
            box('door',leaf,(1.86,4.05,.097),.861 if i==1 else 1.)
            for barY in [-1.868,0,1.865]:
                box('frame',leaf+Z*.068+Y*barY,(1.883,.118,.089),mint)
                for k in [-1,1]:
                    rod(leaf+Z*.139+Y*barY+X*.816*k,leaf+Z*.09+Y*barY+X*.816*k,.05,bolt,5,True)
            bar(leaf+X*s*.875-Y*1.863+Z*.069,leaf-X*s*.875+Y*1.86+Z*.069,.088,mint)
            for k in [-1,1]:bar(leaf+X*.878*k-Y*1.936+Z*.076,leaf+X*.878*k+Y*1.936+Z*.076,.099,iron)
            rod(leaf-X*s*.708-Y*.49+Z*.157,leaf-X*s*.708+Y*.22+Z*.157,.039,iron,6)
            for k in [-1,1]:
                rod(leaf+X*.979*s+Y*(k*1.863-.17)+Z*.123,leaf+X*.979*s+Y*(k*1.863+.17)+Z*.123,.065,iron,6)
        for j in [-1,1]:window(door+Y*3.179+X*j*1.116,X,Z,1.929,.926,.826)
        # Corrugated marquee and triangular knee braces.
        a=front+X*x+Y*4.512+Z*.147
        slope=unit(Z-Y*.14)
        box('roof',a+slope*.968,(5.522,.113,2.17),.84,(X,np.cross(slope,X),slope))
        box('frame',a+slope*2.049,(5.642,.161,.148),iron)
        for j in [-1,1]:
            q=a+X*2.278*j
            bar(q-Y*1.231,q+slope*1.646,.103,iron)
            bar(q-Y*.144,q-Y*.144+slope*2,.124,iron)
        for j in [-1,1]:rod(a+X*j*2.296+slope*1.72,a+X*j*2.296+Y*1.416,.027,iron)
    for j in [-1,1]:
        x=front+X*j*7.045
        window(x+Y*3.184,X,Z,1.137,2.017,.933)
        q=x+X*j*.798+Z*.379
        rod(q+Y*.263,q+Y*5.747,.088,iron,8)
        rod(q+Y*5.747,q+Y*6.267+Z*.162,.088,iron,8)
        rod(q+Y*.263,q+Y*.096+Z*.464,.095,iron,8)
        for i in [1,3,5]:rod(q+Y*i,q+Y*i-Z*.38,.054,bolt,6)
    # Loading aprons and squat steps, deep enough for slight terrain grades.
    box('plinth',front+Z*1.122-Y*1.411,(15.8,3.178,2.325),.682,skip='d')
    for s in [-1,1]:
        c=front+X*.954*s+Z*1.429
        rod(c-Y*.113,c+Y*1.166,.133,orange,10,True)
        for i in range(3):rod(c+Y*(.482+.252*i),c+Y*(.579+.252*i),.137,cream,10)
    # Low utility wing and rooftop ducts at the rear.
    p=vec(-19.259,0,-3.381)
    masonry(p,(6.451,9.96),8.061,.898)
    box('roof',p+Y*8.164,(6.934,.21,10.451),.814)
    for j in range(3):
        q=p-X*3.237+Z*(j-1)*2.77
        window(q+Y*5.529,Z,-X,1.75,2.793,.76)
        window(q+Y*2.014,Z,-X,1.701,1.438,.63)
    for s in [-1,1]:
        x=p+X*(.627+.898*s)-Z*2.696
        rod(x+Y*8.2,x+Y*14.216,.512,grey,16)
        rod(x+Y*14.216,x+X*4.1+Y*15.776,.49,grey,16)
        for i in range(4):rod(x+Y*(8.4+1.781*i),x+Y*(8.51+1.781*i),.547,iron,16)
    ladder(vec(-22.677,0,-.021),8.22,Z,-X)
    ladder(vec(-16.432,8.084,-6.956),18.551,Z,-X)
    ladder(vec(-14.775,26.61,2.208),4.371,X,Z,False)
    # External rainwater and aspiration pipes on the tower.
    for j in range(2):
        a=vec(-8.963+j*.525,6.12,2.273)
        rod(a,a+Y*(18.88-j*.72),.159,iron,10)
        rod(a+Y*(18.88-j*.72),a+Y*(19.49-j*.72)-Z*.74,.164,iron,10)
        for k in range(5):
            h=k*3.516+.745
            rod(a+Y*h,a+Y*(h+.139),.199,orange,10)
            rod(a+Y*h,a+Y*h-Z*.622,.077,bolt,5)
annex()
def serviceDetails():
    # Projecting service walkway at the machinery floor. Broad struts carry
    # the rail deck. A separate service door opens onto the walkway.
    p=vec(-11.29,23.315,2.786)
    box('rust',p,(10.244,.207,1.809),.578)
    for s in [-1,1]:
        bar(p+X*s*5.062-Z*.881,p+X*s*5.062+Z*.919,.139,iron)
        railing(p+Y*.099+X*s*5.-Z*.766,p+Y*.099+X*s*5.+Z*.836,2)
    railing(p+Y*.093-X*5.+Z*.844,p+Y*.093+X*5.+Z*.844,8)
    for k in range(7):
        a=p+X*(k-3)*1.603
        bar(a+Z*.852,a-Z*.969-Y*1.353,.117,iron)
    box('frame',p+Y*1.391-X*2.83-Z*.765,(1.844,2.533,.09),iron)
    box('door',p+Y*1.359-X*2.83-Z*.67,(1.66,2.386,.184),.88)
    plane('glass',p+Y*1.83-X*2.83-Z*.55,X*.537,Y*.338,.52)
    # Outdoor steel staircase on the low wing. The stepped levels are real
    # geometry with stringers, returns, posts and handrails.
    for i in range(4):
        sign=1 if i%2==0 else -1
        a=vec(-21.09+i%2*1.236,8.225+i*4.65375,-3.269-3.041*sign)
        b=a+Y*4.65375+Z*6.082*sign
        side=X*.559
        for s in [-1,1]:
            bar(a+side*s,b+side*s,.154,iron)
            rod(a+side*s+Y*.975,b+side*s+Y*.975,.032,orange)
            for k in range(5):
                c=a+(b-a)*k*.25+side*s
                rod(c,c+Y*.98,.032,iron)
        for k in range(19):
            c=a+(b-a)*(k+.5)/19+Y*.092
            box('frame',c,(1.086,.072,.337),iron,skip='dlr')
        deck=vec(-20.469,b[1],b[2]+sign*.49)
        box('frame',deck,(2.411,.16,1.182),iron)
        railing(deck+Z*.524*sign-X*1.16,deck+Z*.524*sign+X*1.16,2)
        for s in [-1,1]:
            c=deck+X*s*1.086+Z*sign*.414
            segments=1 if i==0 else 2
            rod(c-Y*(4.65375*segments+.025),c,.099,iron)
            for level in range(segments):
                brace=c-Y*(level*4.65375)
                bar(brace-Y*4.65375,brace-X*s*2.172,.063,iron)
        if i==3:
            box('frame',deck+X*2.672,(3.24,.146,1.172),iron)
            for s in [-1,1]:
                start=deck+X*1.155+Z*s*.512
                railing(start,start+X*3.13,3)
                bar(start,start+X*3.25-Y*1.778,.144,iron)
    # Door at the raised bridge between the tower and the return staircase.
    q=vec(-16.376,27.979,-6.733)
    box('frame',q,(.127,2.351,1.431),bolt)
    box('door',q-X*.078,(.086,2.223,1.278),.835)
    plane('glass',q-X*.129+Y*.347,Z*.427,Y*.344,.69)
    # Hinged loading lamps, drains and short drain spouts.
    for x in [-17.882,-9.821]:
        c=vec(x,4.118,12.717)
        bar(c,c+Y*.161,.094,iron)
        box('frame',c,(.819,.165,.313),bolt)
        box('edge',c-Y*.082,(.738,.073,.261),cream)
    # Individual bin numbering on painted raised signs.
    def mark(center,digit):
        points=[(-.237,.472),(.237,.472),(.237,0),(.237,-.472),(-.237,-.472),(-.237,0)]
        for idx in {0:[0,1,2,3,4,5],1:[1,2],2:[0,1,6,4,3],3:[0,1,6,2,3]}[digit]:
            a,b=(points[2],points[5]) if idx==6 else (points[idx],points[(idx+1)%6])
            bar(center+X*a[0]+Y*a[1],center+X*b[0]+Y*b[1],.097,cream,.041)
    for i in range(3):
        q=vec(bins[i][0],10.346,2.83+4.117)
        box('rust',q,(1.99,1.574,.121),.83)
        mark(q+Z*.077-X*.395,0)
        mark(q+Z*.077+X*.394,i+1)
        for s in [-1,1]:
            for k in [-1,1]:
                a=q+X*.839*s+Y*.632*k
                rod(a-Z*.223,a+Z*.08,.052,iron,6,True)
serviceDetails()

# Centre the assembly in the XZ footprint without moving the nominal grade.
allPoints=np.vstack([b[0] for b in batches.values()])
offset=(allPoints.min(axis=0)+allPoints.max(axis=0))*.5
offset[1]=0.
for batch in batches.values():
    batch[0]=np.array(batch[0])-offset
print('Applied offset',-offset)
def export():
    gltf={'asset':{'version':'2.0','generator':'Terrikon grain elevator'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'Mill','mesh':0}],'meshes':[{'name':'Mill','primitives':[]}],'materials':[],'accessors':[],'bufferViews':[],'images':[],'textures':[]}
    data=bytearray()
    def view(blob,**args):
        data.extend(b'\0'*(-len(data)%4))
        gltf['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(blob),**args))
        data.extend(blob)
        return len(gltf['bufferViews'])-1
    def acc(arr,kind='VEC3',dtype='f',normalized=False):
        a=np.array(arr,dtype=dtype)
        v=view(a.tobytes(),target=34963 if kind=='SCALAR' else 34962)
        d=dict(bufferView=v,count=len(a),type=kind,componentType={'f':5126,'H':5123,'B':5121}[dtype])
        if normalized:d['normalized']=True
        if dtype=='f':d.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        gltf['accessors'].append(d)
        return len(gltf['accessors'])-1
    def image(a,size,quality):
        im=Image.fromarray(a)
        if size!=S:im=im.resize((size,size),Image.Resampling.LANCZOS)
        buf=io.BytesIO();im.save(buf,format='JPEG',quality=quality,optimize=True)
        gltf['textures'].append(dict(source=len(gltf['images'])))
        gltf['images'].append(dict(bufferView=view(buf.getvalue()),mimeType='image/jpeg'))
    image(albedo,S,84);image(normal,S,79)
    orm=np.full_like(albedo,255);orm[:,:,1]=rough
    image(orm,768,76)
    verts=tris=0
    points=[]
    for i,(tag,batch) in enumerate(batches.items()):
        name,roughness,metalness=spec[tag]
        v,n,t,uv,c,f=batch
        pbr=dict(roughnessFactor=roughness,metallicFactor=metalness)
        mat=dict(name=name,pbrMetallicRoughness=pbr,doubleSided=True)
        gltf['materials'].append(mat)
        colors=bytes8(np.array(c)*255)
        attrib=dict(POSITION=acc(v),NORMAL=acc(n),COLOR_0=acc(np.column_stack([colors,np.ones(len(v))*255]),'VEC4','B',True))
        if uv:
            pbr.update(baseColorTexture={'index':0},metallicRoughnessTexture={'index':2})
            mat['normalTexture']={'index':1,'scale':.78}
            attrib.update(TANGENT=acc(t,'VEC4'),TEXCOORD_0=acc(uv,'VEC2'))
        assert len(v)<65535
        gltf['meshes'][0]['primitives'].append(dict(material=i,attributes=attrib,indices=acc(f,'SCALAR','H')))
        verts+=len(v);tris+=len(f)//3
        points.extend(v)
    data.extend(b'\0'*(-len(data)%4))
    gltf['buffers']=[dict(byteLength=len(data))]
    meta=json.dumps(gltf,separators=(',',':'),allow_nan=False).encode()
    meta+=b' '*(-len(meta)%4)
    total=28+len(meta)+len(data)
    print(total,'bytes',verts,'vertices',tris,'triangles')
    print('Bounds',np.min(points,axis=0),np.max(points,axis=0))
    assert total<2500000 and tris<55000 and len(batches)<=12
    with open('mill.glb','wb') as out:
        out.write(struct.pack('<4sIIII',b'glTF',2,total,len(meta),0x4e4f534a))
        out.write(meta);out.write(struct.pack('<II',len(data),0x004e4942));out.write(data)
if __name__=='__main__':export()
