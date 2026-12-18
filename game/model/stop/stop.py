"""Generate the Pivden shelter, in metres in glTF axes. Uses NumPy and Pillow.
No downloads. See stop.md for the photographic references and integration notes.
"""
import math, json, struct, os, io
from math import sin,cos,tau
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
rng=np.random.default_rng(413)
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
albedo=np.full((S,S,3),98,dtype='uint8')
normal=np.full_like(albedo,[128,128,255]);rough=np.full((S,S),197,dtype='uint8')
rect={}
def atlas(name,x,y,c,r,height):
    h,w=c.shape[:2]
    gy,gx=np.gradient(height)
    g=np.stack([-gx,gy,np.ones_like(gy)],axis=2)
    g/=np.linalg.norm(g,axis=2,keepdims=True)
    sl=np.s_[y:y+h,x:x+w]
    rect[name]=(x+3,y+3,w-6,h-6)
    albedo[sl]=bytes8(c)
    normal[sl]=bytes8(127.5+g*127.5)
    rough[sl]=bytes8(r)
# Hand-designed tesserae pattern. Curved grain, a rising sun and dark ridges.
def mosaic():
    w,h=1536,640
    img=Image.new('RGB',(w,h),(64,119,130))
    d=ImageDraw.Draw(img)
    teal='#246c82';sky='#6ca5af';ocean='#204d62';deep='#263944';azure='#368692'
    ivory='#e3d8b8';sun='#e9aa4d';red='#b6523e';gold='#cc843a';maroon='#833d36';linen='#cec099'
    cx,cy=928,304
    def fan(a,span,color):
        d.polygon([(cx,cy)]+[(cx+1850*cos(b),cy+1850*sin(b)) for b in [a,a+span]],color)
    for i in range(32):
        fan(i*tau/32,.20,[teal,azure,sky,teal,azure,sky,azure,ocean][i%8])
        if i%2==0:fan(i*tau/32,.023,linen)
    for i,(r,col) in enumerate([(244,ocean),(232,ivory),(214,teal),(201,gold),(185,sun),(172,red),(150,'#d25b35')]):
        d.ellipse((cx-r,cy-r,cx+r,cy+r),col)
    for j in range(4):d.rectangle((cx-150,cy+j*33,cx+150,cy+10+j*39),gold if j%2==0 else sun)
    def hills(p,color):
        d.polygon(p+[(w,h),(0,h)],color)
    hills([(0,311),(278,275),(482,333),(587,353),(764,310),(932,366),(1178,265),(1318,266),(1536,350)],ivory)
    hills([(0,329),(278,292),(482,350),(587,367),(764,326),(932,381),(1178,282),(1318,282),(1536,369)],ocean)
    hills([(0,439),(212,304),(312,304),(642,449),(798,389),(1041,407),(1257,336),(1324,328),(1536,385)],deep)
    hills([(0,414),(478,368),(740,447),(920,392),(1154,329),(1326,292),(1536,294)],linen)
    hills([(0,435),(478,387),(740,466),(920,409),(1154,342),(1326,309),(1536,311)],gold)
    for k,color in enumerate([maroon,red,gold,ivory,teal,deep,azure,teal,sky]):
        y=421+k*31
        hills([(0,y),(108,y-16),(579,y-21),(879,y+20-k*7),(1185,y-76),(1360,y-90),(1536,y-78)],color)
    # Sheaves cut into the geometric field as long, graduated diamonds.
    def wheat(x,y,angle,n,step):
        v=np.array([sin(angle),-cos(angle)])
        l=np.array([cos(angle),sin(angle)])
        root=np.array([x,y])
        d.line([tuple(root-v*311),tuple(root+v*(n*step))],deep,33)
        d.line([tuple(root-v*311),tuple(root+v*(n*step))],ivory,12)
        for k in range(n):
            for s in (-1,1):
                o=root+v*(k*step+7*s)
                reach=(2.18-k*.118)*step
                run=(1.87+k*.03)*step
                for inset,col in [(1,deep),(.83,(sun if s==1 else ivory) if k%3 else (ivory if s==1 else sun))]:
                    a=o+v*(1-inset)*step
                    b=l*reach*s*inset
                    c=v*run*inset
                    d.polygon([tuple(t) for t in (a,a+b*.182+c*.48,a+b+c,a+b*.62+c*.254)],col)
    for arg in [(218,359,-.37,5,39),(364,355,.021,7,40),(494,359,.46,5,42),(1348,605,-.14,5,34),(1452,597,.27,5,32)]:wheat(*arg)
    for j,col in enumerate((deep,ivory,ocean)):
        r=j*12;d.rectangle((r,r,w-r-1,h-r-1),outline=col,width=13)
    # Mild irregularity in the tessera grid, pitted faces, missing fragments.
    yy,xx=np.mgrid[:h,:w].astype('f')
    gx=(xx+noise(w,h,48)*2.6+noise(w,h,10)*.54)/11.1
    gy=(yy+noise(w,h,59)*2.4+noise(w,h,10)*.50)/11.21
    ix=gx.astype(int);iy=gy.astype(int)
    tile=np.asarray(img)[np.clip((iy*11.21+6).astype(int),0,h-1),np.clip((ix*11.1+6).astype(int),0,w-1)].astype('f')
    tint=rng.normal(size=(66,148))[iy,ix]
    pit=noise(w,h,1)
    sand=noise(w,h,7)
    cracks=noise(w,h,43)*.45+sand*.19+noise(w,h,4)*.1
    lost=clip((cracks+.18*tint+((yy/h)**8)*.58-1.10)*9)
    lost=np.maximum(lost,(rng.uniform(size=(66,148))[iy,ix]>.988))
    m=clip((np.minimum(abs(gx-np.rint(gx)),abs(gy-np.rint(gy)))+.015*pit-.015)*11)*(1-lost)
    weather=9*noise(w,h,41)+5*noise(w,h,3,118)+pit*5
    hue=rng.normal(size=(66,148,3))[iy,ix]
    tile=tile*(1+tint[...,None]*.083)+hue*4
    rgb=mix([110,101,87],tile,m)+(weather+lost*(sand*12+pit*13))[...,None]
    stain=clip((yy/h)**6+noise(w,h,13,91)*.08)*.28
    rgb*=1-stain[...,None]
    atlas('mosaic',0,0,rgb,197-79*m+tint*10+pit*8,.56*m+pit*.035+lost*pit*.15+m*tint*.103)
mosaic()
# Limewash over porous concrete, spalled and stained by seepage.
def paint(name,x,y,w,h,top,under,amount,runoff,aged):
    yy,xx=np.mgrid[:h,:w].astype('f')
    p=noise(w,h,1);a=noise(w,h,49);b=noise(w,h,13);c=noise(w,h,4)
    micro=noise(w,h,2)
    streak=noise(w,h,5,h*.43)+noise(w,h,2,h*.85)*.45
    shade=yy/h
    edge=np.maximum(shade**8,(1-shade)**6)
    wear=clip((a*.55+b*.48+c*.25+p*.27+edge*1.35+streak*.32-amount)*3.2)
    holes=clip((p+c*.43-1.48)*.86)
    color=mix(top,under,wear)
    drips=clip((streak+.5*a-.8)*.8)*((1-shade)**2.4+shade**9)
    color+=((a*7+b*4+c*7+micro*4+p*7)*(1+.85*wear)-holes*16-streak*3)[...,None]
    color-=drips[...,None]*np.array([44,50,59])*runoff
    color-=edge[...,None]*np.array([16,17,18])*aged
    atlas(name,x,y,color,188+wear*34+p*6,.088*p+.18*c+.14*b-.4*wear-.18*holes)
paint('wall',0,644,495,640,[194,185,158],[124,119,105],1.51,1.3,1.61)
paint('blue',724,644,364,317,[58,108,119],[110,74,53],1.34,.83,.5)
paint('steel',724,966,364,318,[58,69,67],[112,66,42],.87,1.,1)
paint('fascia',0,1290,1536,131,[183,181,160],[104,97,82],1.23,1.22,1.)
paint('tar',0,1427,1536,109,[71,70,65],[85,78,67],1.21,.68,.5)
def paving():
    w,h=221,640
    grit=noise(w,h,1);a=noise(w,h,29);b=noise(w,h,7);c=noise(w,h,2)
    wash=clip(noise(w,h,48)*.8-.31)
    variation=a*7+b*9+c*7+grit*11+wash*14
    chip=clip((grit+b*.24+c*.3-1.6)*1.9)
    rgb=mix([134,128,112],[78,72,61],chip)+variation[...,None]
    hairline=Image.new('L',(w,h))
    pen=ImageDraw.Draw(hairline)
    for k in range(9):
        x=u(0,w);y=u(0,h);dx=u(-2,2);dy=u(-6,6)
        for i in range(28):
            r,s=x+dx+u(-4,4),y+dy+u(-5,5)
            pen.line((x,y,r,s),int(u(150,255)),width=1)
            x,y=r,s
    lines=np.asarray(hairline)/255
    atlas('pavement',499,644,rgb-lines[...,None]*55,219-wash*37+grit*6,.15*grit+.18*c-.514*lines-.22*chip)
paving()
def wood():
    w,h=444,320
    a,b,c=noise(w,h,180,4),noise(w,h,77,1.2),noise(w,h,1)
    grain=noise(w,h,120,21)*7+a*10+b*15
    chips=clip((grain+noise(w,h,23,12)*38+c*10-13)/20)
    color=mix([106,70,43],[150,130,100],chips)+(grain*.61+c*8)[...,None]
    atlas('wood',1092,644,color,195+b*12,.09*a+.102*b+.05*c)
wood()
def signage():
    img=Image.new('RGB',(221,311),'#275180');d=ImageDraw.Draw(img)
    d.rounded_rectangle((2,2,218,308),11,outline='#c6c3a9',width=7)
    d.rounded_rectangle((21,21,200,222),6,'#e1ddc2')
    dark='#242928';light='#e1ddc2'
    d.rounded_rectangle((34,97,186,154),9,dark)
    d.rectangle((34,129,186,158),dark)
    for i in range(5):d.rectangle((42+i*28,107,63+i*28,128),light)
    d.rectangle((42,130,60,146),light)
    d.line([(63,140),(186,140)],light,3)
    for i in (68,159):
        d.ellipse((i-12,145,i+12,170),dark)
        d.ellipse((i-5,152,i+5,162),light)
    d.rectangle((35,174,184,179),dark)
    for i in (15,294):d.ellipse((107,i-3,113,i+3),'#554237')
    def weather(i,name,x,y,r):
        w,h=i.size
        a=noise(w,h,2);b=noise(w,h,1);c=noise(w,h,54)
        d=noise(w,h,2,108)
        speck=clip((a*.83+b*.3+c*.3-1.6)*2)
        rgb=mix(np.array(i),[102,71,45],speck)+(b*4+d*3+c*6)[...,None]
        atlas(name,x,y,rgb,r+speck*48,b*.025-.23*speck)
    weather(img,'bus',1092,969,138)
    img=Image.new('RGB',(218,311),'#c3b898');d=ImageDraw.Draw(img)
    d.rectangle((12,10,205,296),outline='#55483e',width=3)
    def text(x,y,label,size):
        f=ImageFont.truetype(os.getenv('SHELTER_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'),size)
        d.text((x,y),label,font=f,fill=dark,anchor='mm')
    text(109,32,'РОЗКЛАД',26)
    for i in range(7):
        y=56+30*i
        d.line((15,y,204,y),fill=dark,width=1)
        for k in range(3):
            text(48+k*61,y+17,'%02d:%02d'%(6+i*2+k//2,5+k*20),15)
    for x in (80,141):d.line((x,56,x,266),fill=dark)
    d.line((13,266,205,266),fill=dark)
    for i in range(4):d.line((u(20,44),273+i*4,u(141,198),273+i*4),'#897763')
    weather(img,'chart',1317,969,206)
signage()
# One mesh grouped by material. Every region shares the same texture triplet.
materials=[('Limewashed concrete',1.,.02),('Tessellated earthenware',.93,.035),('Paint and oxidised steel',.85,.34),('Weathered oak',1.,0),('Printed timetable',1.,0)]
M={'mosaic':1,'steel':2,'blue':2,'bus':2,'wood':3,'chart':4}
batches=[[[],[],[],[],[],[]] for _ in materials]
def vec(*a):return np.array(a,float)
X,Y,Z=np.eye(3);O=vec(0,0,0)
def unit(v):return v/max(float(np.linalg.norm(v)),1e-8)
def triQuad(mat,points,tc=None,tone=1.,invert=False,ao=1):
    p=np.asarray(points)
    bounds=rect[mat];n=len(p)
    if tc is None:
        tc=[(0,1),(1,1),(1,0),(0,0)][:n]
    uv=(np.asarray(tc)*np.asarray(bounds[2:])+np.asarray(bounds[:2]))/S
    delta=np.diff(p[:3],axis=0);ab,bc=delta
    cross=np.cross(ab,bc)
    if np.linalg.norm(cross)<1e-12:return
    normal=unit(cross)
    d1,d2=np.diff(uv[:3],axis=0)
    det=d1[0]*d2[1]-d1[1]*d2[0]
    tang=unit((d2[1]*ab-d1[1]*bc)/det) if abs(det)>1e-10 else unit(ab)
    sign=1 if det>0 else -1
    if invert:normal*=-1;sign*=-1
    pos,nrm,tan,tex,col,idx=batches[M.get(mat,0)]
    index=len(pos)
    pos.extend(p);nrm.extend([normal]*n);tan.extend([[*tang,sign]]*n);tex.extend(uv)
    for v in p:
        x,y,z=v
        c=(.55+.45*min(1,max(0,y*3.4))) if ao else 1.
        c*=tone
        col.append([c,c,c])
    for i in range(1,n-1):idx.extend((index,index+i+1,index+i) if invert else (index,index+i,index+i+1))
def quad(m,a,b,c,d,tone=1,tc=None):
    triQuad(m,[a,b,c,d],tc,tone)
def box(m,p,size,tone=1.,axis=(X,Y,Z),skip='',tile=None):
    sx,sy,sz=size;dx,dy,dz=[v*s*.5 for v,s in zip(axis,size)]
    def f(tag,a,b,c,coeff):
        if tag in skip:return
        midpoint=p+c
        uv=tile
        if uv is None and m in ('blue','wall','wood','steel','tar'):
            # Maintain the scale of woodgrain and corrosion on short pieces.
            ww=max(.08,min(1,np.linalg.norm(a)*1.24));hh=max(.061,min(1,np.linalg.norm(b)*1.36))
            if m=='wood':ww=max(.19,ww)
            x=u(0,1-ww);y=u(0,1-hh)
            uv=[(x,y+hh),(x+ww,y+hh),(x+ww,y),(x,y)]
        quad(m,midpoint-a-b,midpoint+a-b,midpoint+a+b,midpoint-a+b,tone*coeff,uv)
    f('f',dx,dy,dz,1);f('b',-dx,dy,-dz,1)
    f('r',-dz,dy,dx,.93);f('l',dz,dy,-dx,.93)
    f('t',dx,-dz,dy,1.04);f('d',dx,dz,-dy,.57)
def rotX(a):
    return X,Y*cos(a)+Z*sin(a),Z*cos(a)-Y*sin(a)
def rod(m,p,q,r,tone=1.,sides=8,cap=True):
    e=unit(q-p)
    a=unit(np.cross(e,Z if abs(e[2])<.95 else Y))
    b=np.cross(e,a)
    ring=[(a*cos(t)+b*sin(t))*r for t in (tau*np.arange(sides+1)/sides)]
    for i in range(sides):
        u,v=ring[i:i+2]
        t0=i/sides;t1=(i+1)/sides
        quad(m,p+u,p+v,q+v,q+u,tone,[(t0,1),(t1,1),(t1,0),(t0,0)])
        if cap:
            triQuad(m,[p,p+v,p+u],tone=tone*.68)
            triQuad(m,[q,q+u,q+v],tone=tone)
def plank(m,p,width,height,depth,bevel,axis=(X,Y,Z),tone=1.,full=False,omitTop=False):
    a,b,c=axis
    h=height/2;d=depth/2;r=bevel
    ring=[(-h+r,-d),(-h,-d+r),(-h,d-r),(-h+r,d),(h-r,d),(h,d-r),(h,-d+r),(h-r,-d)]
    left=p-a*width/2;right=p+a*width/2
    pts=[b*y+c*z for y,z in ring]
    offset=u(0,.68)
    for i in range(8):
        v,w=pts[i],pts[(i+1)%8]
        uv=None if full else [(0,offset+.28),(1,offset+.28),(1,offset),(0,offset)]
        q=[.68,.56,.81,1.,1.05,1.,.97,.91][i]
        if i!=5 or not omitTop:quad(m,left+v,right+v,right+w,left+w,q*tone,uv)
        triQuad(m,[left,left+v,left+w],tone=tone*.87)
        triQuad(m,[right,right+w,right+v],tone=tone*.87)
def patch(m,x0,x1,y0,y1,z,back=False,shade=1):
    for i,(l,r) in enumerate(zip([0,.045,.36,.71,.958],[.045,.36,.71,.958,1])):
        for j,(b,t) in enumerate(zip([0,.101,.24,.68,.89],[.101,.24,.68,.89,1])):
            poly=[]
            for h,k in [(l,b),(r,b),(r,t),(l,t)]:
                poly.append(vec((1-h)*x0+h*x1,(1-k)*y0+k*y1,z))
            tc=[(l,1-b),(r,1-b),(r,1-t),(l,1-t)]
            triQuad(m,poly,tc,shade,back)
            # Seamless contact tint under the canopy and in vertical corners.
            colors=batches[M.get(m,0)][4]
            for k,(u,v) in enumerate(tc):
                ao=(.78 if u in (0.,1.) else 1.)*(.54 if v==0 else .7 if v==1 else 1.)
                colors[-4+k]=[x*ao for x in colors[-4+k]]
def shelter():
    # Kerbed pavement in three expansion-jointed precast panels.
    for i in range(3):
        x=(i-1)*1.828
        plank('wall',vec(x,.076,0),1.821,.152,2.45,.019,tone=.67,full=True,omitTop=True)
        # Exposed aggregate, with darkening towards the inner corners and a
        # broad contact stain below each support. Each slab has distinct UVs.
        roll=i*.271
        for j in range(10):
            for k in range(14):
                pts=[];uv=[];tint=[]
                for l,h in [(j,k),(j+1,k),(j+1,k+1),(j,k+1)]:
                    a=l/10;b=h/14
                    xp=x+(a-.5)*1.821;zp=(.5-b)*2.411
                    pts.append(vec(xp,.152,zp))
                    uv.append((1-a if i==1 else a,roll+b*.454))
                    t=min(1.,.51+max(0,zp+.81)*.74)
                    if zp<.15:t*=.65+.35*min(1,abs(abs(xp)-2.397)*3)
                    for leg in [-1.665,-.169,1.361,2.035]:
                        t*=1-.49*math.exp(-((xp-leg)**2+(zp+.43)**2)*13.2)
                    tint.append(t*.934)
                triQuad('pavement',pts,uv,ao=0)
                batches[0][4][-4:]=[[v,v,v] for v in tint]

        for k in range(4):
            box('fascia',vec(x-.684+k*.456,.088,1.22),(.448,.11,.025),.72 if k%2==0 else .36,skip='b')
    # Rear bearing wall and dado, including rear surface joints.
    box('wall',vec(0,1.365,-.96),(4.97,2.47,.186),.88,skip='fb')
    patch('wall',-2.485,2.485,.15,2.6,-1.053,True)
    box('blue',vec(0,.348,-.863),(4.98,.396,.043),.83)
    box('blue',vec(0,.373,-1.049),(4.97,.45,.036),.9)
    for x in [-2.397,-.815,.815,2.397]:
        box('fascia',vec(x,1.57,-1.065),(.044,1.935,.047),.77)
    for x in [-2.392,2.392]:box('wall',vec(x,1.54,-.862),(.216,2.08,.044),.69)
    box('wall',vec(0,1.52,-.851),(4.74,2.08,.049),.95)
    patch('mosaic',-2.325,2.325,.531,2.469,-.8257,False,1.01)
    # Lower coping, drip groove and thin tile backer.
    plank('wall',vec(0,.512,-.834),4.724,.047,.067,.007,tone=.73)
    plank('tar',vec(0,.482,-.852),4.682,.011,.033,.003,tone=.55)
    for s in (-1,1):
        # Inclined side fins, tapering from broad foot to cantilever spring.
        def corner(h,d,x):
            return vec(s*(2.511-.177*h+x),.15+h*2.424,-1.093+(1.17+.77*h)*d)
        def panel(off,mat,l,r,b,t,shade,reverse=False,uv=None):
            p=[corner(h,d,off) for d,h in ((l,b),(r,b),(r,t),(l,t))]
            triQuad(mat,p,uv,shade,(s==1)^reverse)
        panel(-.093,'wall',0,1,0,1,.75,True)
        panel(.093,'wall',0,1,0,1,1)
        panel(.096,'blue',.005,.999,0,.162,.91)
        panel(-.096,'blue',.005,.999,0,.162,.74,True)
        crop=.069 if s==-1 else .432
        panel(.098,'mosaic',.053,.925,.216,.94,.98,False,[(crop,.939),(crop+.318,.939),(crop+.318,.067),(crop,.067)])
        for k in (0.,1.):
            p=[corner(h,k,x) for x,h in [(-.093,0),(.093,0),(.093,1),(-.093,1)]]
            triQuad('wall',p,[(.675,1),(.771,1),(.771,0),(.675,0)],.82,(s<0)^(k==0))
            if k==1:
                aa=corner(.03,1,0);bb=corner(.985,1,0)
                v=unit(bb-aa);normal=unit(np.cross(X,v));xx=np.cross(v,normal)
                box('blue',(aa+bb)/2+normal*.013,(.126,np.linalg.norm(bb-aa),.035),.92,(xx,v,normal))
                for h in (.09,.73,.93):
                    p=corner(h,1,0)+normal*.03
                    rod('steel',p,p+normal*.009,.013,.88,6)
    # Cast-in-place cantilever. Shallow soffit beams carry a built-up tar roof.
    box('wall',vec(0,2.581,-.056),(5.3,.145,2.334),.8)
    for x in [-2.45,-1.26,0,1.26,2.45]:
        plank('wall',vec(x,2.501,-.006),2.33,.115,.129,.012,(Z,Y,-X),.727)
    plank('wall',vec(0,2.667,0),5.528,.192,2.469,.033,tone=1.,full=True)
    plank('fascia',vec(0,2.691,1.19),5.6,.245,.12,.011,tone=.98,full=True)
    plank('fascia',vec(0,2.691,-1.19),5.6,.245,.12,.011,tone=.91,full=True)
    for x in [-2.741,2.741]:
        plank('fascia',vec(x,2.691,0),2.273,.245,.118,.008,(Z,Y,-X),tone=.96,full=True)
    for x in [-2.77,2.77]:box('blue',vec(x,2.594,.0),(.045,.054,2.461),.94)
    for z in [-1.216,1.216]:
        box('blue',vec(0,2.552,z),(5.558,.054,.062),.82)
        box('steel',vec(0,2.803,z),(5.596,.034,.064),.75)
    for i in range(6):
        x=-2.307+i*.923
        box('tar',vec(x,2.779,0),(.918,.037,2.41),.85)
        box('tar',vec(x+.449,2.8,0),(.035,.02,2.425),.73)
    # Small cable conduit and old bulkhead fitting under roof.
    for x in [-1.971,1.971]:
        rod('steel',vec(x,2.498,-.76),vec(x,2.498,.616),.011,.72,6)
        box('steel',vec(x,2.468,.383),(.354,.066,.148),.79)
        plank('wall',vec(x,2.426,.383),.291,.045,.115,.015,tone=1.08)
        for k in range(4):
            box('steel',vec(x+(k-1.5)*.064,2.428,.383),(.006,.063,.133),.86)
shelter()
def bench():
    # Season-warped individual boards on rectangular bent steel frames.
    for i in range(4):
        z=-.575+.11*i
        plank('wood',vec(-.158,.587+u(-.003,.003),z),3.49-u(.004,.033),.044,.101,.006,rotX(u(-.024,.028)),u(.74,1.))
    for j in range(2):
        plank('wood',vec(-.158,.83+j*.139,-.652-j*.025),3.453+u(0,.011),.117,.035,.005,rotX(-.153),u(.81,.985))
    for x in (-1.665,-.169,1.361):
        for z in (-.574,-.271):
            box('steel',vec(x,.338,z),(.047,.368,.053),.91)
            box('steel',vec(x,.163,z),(.116,.025,.093),.65)
            for s in (-1,1):
                p=vec(x+s*.04,.176,z)
                rod('steel',p,p+Y*.009,.009,.82,6)
        box('blue',vec(x,.542,-.415),(.052,.049,.491),.77)
        box('blue',vec(x,.77,-.682),(.044,.51,.048),.74,rotX(-.152))
        for i in range(4):
            p=vec(x,.608,-.576+.11*i)
            rod('steel',p,p+Y*.0068,.012,.82,7)
        for i in range(2):
            p=vec(x,.83+i*.139,-.636-i*.025)
            rod('steel',p,p+Z*.009,.013,.81,7)
    box('steel',vec(-.159,.487,-.566),(3.094,.038,.041),.71)
bench()
def fittings():
    # Double-sided enamel plate on one oblique canopy bracket.
    x=2.235;z=.984
    angle=.49
    side=X*cos(angle)-Z*sin(angle);look=X*sin(angle)+Z*cos(angle)
    basis=(side,Y,look)
    rod('steel',vec(x,2.309,z),vec(x,2.54,z),.023)
    box('steel',vec(x,2.462,z),(.252,.038,.089),.91,basis)
    box('steel',vec(x,2.064,z),(.403,.56,.035),.78,basis)
    for s in (-1,1):
        p=vec(x,2.064,z)+look*s*.018
        a,b=side*s*.197,Y*.274
        quad('bus',p-a-b,p+a-b,p+a+b,p-a+b)
        for q in (-.241,.241):
            c=p+Y*q
            rod('steel',c,c+look*s*.005,.008,.94,6)
    # Printed timetable in a painted sheet-metal frame.
    box('blue',vec(-2.086,1.59,-.794),(.401,.545,.041))
    box('steel',vec(-2.086,1.59,-.768),(.362,.511,.022))
    p=vec(-2.086,1.59,-.755)
    a=X*.169;b=Y*.241
    quad('chart',p-a-b,p+a-b,p+a+b,p-a+b,.843)
    for s in [-1,1]:
        for t in [-1,1]:
            q=p+X*(s*.163)+Y*(t*.231)
            rod('steel',q,q+Z*.004,.007,.82,6)
    # Hinged steel litter bin with a rolled opening and two pivot studs.
    x,z=2.036,-.236
    c=vec(x,.537,z)
    sides=18
    for s in (-1,1):
        box('steel',vec(x+.196*s,.381,z),(.029,.458,.028))
        box('steel',vec(x+.196*s,.165,z),(.099,.027,.113))
        rod('steel',c+X*.137*s,c+X*.225*s,.02,.78,8)
    for i in range(sides):
        ui=i/sides;vi=(i+1)/sides
        a=X*sin(ui*tau)+Z*cos(ui*tau);b=X*sin(vi*tau)+Z*cos(vi*tau)
        for m,r0,r1,h0,h1,t in [('blue',.122,.166,-.25,.134,.85),('steel',.168,.171,.124,.144,.92),('steel',.171,.15,.144,.144,.78),('steel',.15,.117,.144,-.235,.46)]:
            p,q=c+Y*h0,c+Y*h1
            quad(m,p+a*r0,p+b*r0,q+b*r1,q+a*r1,t,[(ui,1),(vi,1),(vi,0),(ui,0)])
    rod('tar',c-Y*.252,c-Y*.228,.122,.39,18)
fittings()
# Small windblown litter. Shallow curled midrib, facets and the dry stem.
for k in range(51):
    theta=u(0,tau)
    a=X*cos(theta)+Z*sin(theta)
    v=unit(np.cross(a,Y))
    r=u(.023,.055)
    x=u(-2.245,2.21);z=u(-.665,1.1)
    if k<25:z=u(-.697,-.334)
    if k>43:x=u(-2.319,-2.179)
    p=vec(x,.154,z)
    q=p+a*r*1.35+Y*u(.003,.012);w=p-a*r*.73
    h=p+Y*u(.007,.015)
    for s in [-1,1]:
        b=p+v*s*r*.438;tip=q-a*r*.59+v*s*r*.32
        tint=u(.55,.98)
        for f in [[w,h,b],[b,h,tip],[h,q,tip]]:
            triQuad('wood',f,tone=tint,invert=(s<0),ao=0)
            batches[3][4][-3:]=[[tint*1.23,tint*.945,tint*.587]]*3
    triQuad('wood',[w-v*.001,w+v*.001,w-a*r*.53+Y*.006],tone=.72)
# Loose paper edge lifting from the concrete.
for i in range(3):
    p=vec(1.195+i*.044,.155,.559+i*.011)
    t=X*.044+Z*.011
    edge=Z*.081-X*.02
    quad('chart',p,p+edge,p+t+edge+Y*.006*i,p+t,.72,[(.14,.28),(.61,.28),(.61,.41),(.14,.41)])

def export():
    gltf={'asset':{'version':'2.0','generator':'Terrikon — rural bus shelter'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'Pivden','mesh':0}],'meshes':[{'name':'Pivden','primitives':[]}],'materials':[],'accessors':[],'bufferViews':[],'images':[],'textures':[]}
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
    image(albedo,S,86);image(normal,S,79)
    # Red and blue channels are kept near unity for the metal-roughness map.
    orm=np.full_like(albedo,255);orm[:,:,1]=rough
    image(orm,768,76)
    verts=tris=0
    for i,(name,roughness,metalness) in enumerate(materials):
        v,n,t,uv,c,f=batches[i]
        pbr=dict(baseColorTexture={'index':0},roughnessFactor=roughness,metallicFactor=metalness,metallicRoughnessTexture={'index':2})
        mat=dict(name=name,pbrMetallicRoughness=pbr,normalTexture={'index':1,'scale':.86},doubleSided=True)
        gltf['materials'].append(mat)
        rgb=bytes8(np.array(c)*255)
        attrib=dict(POSITION=acc(v),NORMAL=acc(n),TANGENT=acc(t,'VEC4'),TEXCOORD_0=acc(uv,'VEC2'),COLOR_0=acc(np.column_stack([rgb,np.ones(len(v))*255]),'VEC4','B',True))
        gltf['meshes'][0]['primitives'].append(dict(material=i,attributes=attrib,indices=acc(f,'SCALAR','H')))
        verts+=len(v);tris+=len(f)//3
    data.extend(b'\0'*(-len(data)%4))
    gltf['buffers']=[dict(byteLength=len(data))]
    meta=json.dumps(gltf,separators=(',',':'),allow_nan=False).encode()
    meta+=b' '*(-len(meta)%4)
    total=28+len(meta)+len(data)
    assert total < 2_000_000 and tris<15_000
    print(total,'bytes',verts,'vertices',tris,'triangles')
    with open('stop.glb','wb') as out:
        out.write(struct.pack('<4sIIII',b'glTF',2,total,len(meta),0x4e4f534a))
        out.write(meta);out.write(struct.pack('<II',len(data),0x004e4942));out.write(data)
if __name__=='__main__':export()
