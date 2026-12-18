"""Create the original Stepp cafe GLB. Coordinates in metres, +Y up, +Z front."""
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
def patina(name,x,y,w,h,top,under,amount,corrugation=0):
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
    atlas(name,x,y,color,163+wear*54+p*6,.07*p+.12*c+.11*b-.43*wear-.18*holes+ridge)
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
    brick=np.array([198,180,145])+tint*7+(tone*11+b*7+c*7)[...,None]
    erosion=clip((c*.35+dust*.28+b*.38-1.12)*2)
    rgb=mix([123,119,107],brick,mask*(1-erosion))
    rgb+=(mortar+c*6+dust*8-clip((dist-1.0)*2)*clip((1.96-dist)*2)*18)[...,None]
    relief=mask*(.93+tone*.125)+dust*.084+c*.163-erosion*.47
    atlas('brick',0,308,rgb,211+tone*8+dust*6,relief)
bricks()
patina('roof',512,308,504,504,[89,112,112],[115,68,43],1.53,27)
patina('stone',1280,820,256,716,[149,143,120],[99,92,76],1.52)
def timber():
    w=h=504
    yy,xx=np.mgrid[:h,:w].astype('f')
    drift=noise(w,h,37,8)
    fibers=noise(w,h,114,2)*9+noise(w,h,33,1)*11+np.sin(yy*.73+.44*drift)*5
    grain=noise(w,h,1)*8+noise(w,h,99,17)*11+fibers
    peeled=clip((noise(w,h,52,5)*11+grain-17)/34)
    c=mix([111,74,45],[166,139,104],peeled)+grain[...,None]*.61
    atlas('wood',1024,308,c,192+fibers*.76,grain*.009)
timber()
def typography(im):
    pen=ImageDraw.Draw(im)
    def write(x,y,t,k,c,light=False):
        font=ImageFont.truetype(os.getenv('CAFE_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'),k)
        pen.text((x,y),t,font=font,fill=c,anchor='mm',stroke_width=int(not light),stroke_fill=c)
    return pen,write
def signs():
    w,h=1536,300
    im=Image.new('RGB',(w,h),'#224a4c')
    pen,write=typography(im)
    ivory='#f3dfb2';ochre='#dd9944';pink='#e46140'
    pen.rounded_rectangle((14,14,1521,285),46,outline=ochre,width=6)
    pen.rounded_rectangle((23,23,1512,276),38,outline='#c27538',width=2)
    # Saucer, cup and hand-drawn curling steam.
    pen.ellipse((63,44,277,256),fill='#aa4631',outline=ivory,width=6)
    pen.ellipse((182,139,249,182),outline=ivory,width=9)
    pen.rounded_rectangle((108,143,219,196),26,fill=ivory)
    pen.rectangle((108,135,219,161),fill=ivory)
    pen.rounded_rectangle((93,202,234,211),4,fill=ivory)
    for x in [133,164,193]:
        pen.line([(x+7*sin(y*.109),y) for y in range(75,122)],fill=ivory,width=7)
    for y in (82,218):pen.line((324,y,666,y),ochre,6)
    write(493,153,'К А Ф Е',78,ivory)
    # Shadows and a flush, thin warm highlight around the raised lettering.
    for y,x,c in [(4,4,'#0e2728'),(0,0,ivory)]:write(1076+x,144+y,'СТЕПЬ',202,c)
    for i in [51,1481]:
        for y in [44,254]:
            pen.ellipse((i-6,y-6,i+6,y+6),'#795943')
            pen.ellipse((i-4,y-5,i+3,y+1),'#d5bb94')
    a=noise(w,h,2);b=noise(w,h,1);c=noise(w,h,24)
    chips=clip((a*.83+b*.3+c*.3-1.6)*2)
    rgb=mix(np.array(im),[101,63,38],chips)+(b*4+c*7+noise(w,h,3,111)*7)[...,None]
    atlas('sign',0,0,rgb,141+chips*55,b*.024-chips*.24)
    im=Image.new('RGB',(236,360),'#283a33');pen,write=typography(im)
    write(117,53,'МЕНЮ',47,ivory)
    for y in [93,281]:pen.line((20,y,216,y),ivory,3)
    for i,s in enumerate(['Борщ','Вареники','Пироги','Чай и кофе']):write(118,127+44*i,s,31,'#dfd8bd',True)
    write(118,318,'8 – 22',29,ivory)
    grain=noise(236,360,1)
    atlas('menu',1034,1174,np.array(im)+(grain*13)[...,None],211+grain*5,grain*.022)
    im=Image.new('RGB',(250,74),'#8e3924');pen,write=typography(im)
    write(125,37,'ОТКРЫТО',39,ivory)
    atlas('open',772,1174,np.array(im),169,noise(250,74,1)*.025)
signs()
def canvas():
    w,h=504,346
    yy,xx=np.mgrid[:h,:w].astype('f')
    fraction=((xx-3)/(w-6)*14.0)
    stripe=clip(np.sin(fraction*pi)*90+.5)
    weave=noise(w,h,1)
    marks=weave*5+noise(w,h,3,70)*5+noise(w,h,30)*6
    rib=np.exp(-np.abs(fraction-np.rint(fraction))*17)
    wet=(yy/h)**8*(17+noise(w,h,5,50)*13)
    c=mix([221,204,165],[165,54,41],stripe)+(marks-11*rib-wet)[...,None]
    atlas('cloth',768,820,c,211+weave*9,.29*rib+.107*weave+.35*np.sin(xx*.105))
canvas()
def glass():
    # The window is a decorated, self-lit shopfront. Curtains, silhouettes,
    # pinched lampshades and reflected sky are painted here in the atlas.
    w,h=760,712
    yy,xx=np.mgrid[:h,:w].astype('f')
    field=np.zeros((h,w))
    for cx in [151,547]:
        field+=np.exp(-((xx-cx)/208)**2-((yy-324)/231)**2)
    c=mix([64,46,38],[230,164,79],clip(field*.91))

    im=Image.fromarray(bytes8(c));d=ImageDraw.Draw(im)
    for k in range(2):
        x=151+k*396
        d.line((x,0,x,187),'#3a3024',6)
        d.ellipse((x-45,169,x+45,253),'#ffe3a2')
        d.polygon([(x-26,147),(x+26,147),(x+89,212),(x-89,212)],'#aa6633')
        d.ellipse((x-89,197,x+89,223),'#ffdf95')
        d.ellipse((x-77,204,x+77,221),'#fff4c9')
        d.rectangle((x-94,329,x+94,445),'#64492b')
        d.rectangle((x-85,338,x+85,436),'#ba8752')
        d.polygon([(x-85,389),(x-22,361),(x+6,408),(x+71,365),(x+85,391),(x+85,435),(x-85,435)],'#927449')
    for s in [-1,1]:
        x=381+s*373
        for y in range(h):
            span=int(82+111*(1.-y/h)**3+32*(y/h)**4)
            d.line((x,y,x-s*span,y),'#ad7542')
    for i in range(3):
        x=104+i*257
        d.rectangle((x-132,569,x+84,596),'#483223')
        d.rectangle((x-19,592,x+4,711),'#322921')
        d.ellipse((x+15,529,x+44,570),'#644226')
        for q in range(8):
            dx=int(u(-25,25));y=int(u(471,523))
            d.line((x+29,540,x+29+dx,y),'#39422d',3)
            d.ellipse((x+18+dx,y-7,x+39+dx,y+11),'#4a492c')
    rgb=np.array(im.filter(ImageFilter.GaussianBlur(radius=2.2))).astype(float)
    edges=clip((np.abs(xx-w/2)-293+121*(1.-yy/h)**3)/32.)
    grain=noise(w,h,1)
    rgb+=((np.sin(xx*.175)*18+np.sin(xx*.066)*14)*edges+grain*4+noise(w,h,2,170)*5)[...,None]
    reflected=clip((1.-yy/h)*.22+.04*noise(w,h,84))
    rgb=mix(rgb,[120,154,176],reflected)
    atlas('glass',0,820,rgb,80+grain*3,grain*.008)
glass()
spec={
 'brick':('Pale sand lime brick',1.,.005),'stone':('Coarse concrete',1.,.02),
 'metal':('Corrugated steel',.95,.37),'timber':('Varnished wood',.88,.013),
 'cloth':('Aged sailcloth',.98,.001),'glass':('Amber windows',.76,.126),
 'frame':('Painted metal',.64,.375),'edge':('Enamel and plaster',.82,.011),
 'sign':('Enamel sign',.78,.175),'lamp':('Filament lamp',.38,.03)}
category={'open':'sign','brick':'brick','stone':'stone','glass':'glass','menu':'timber','wood':'timber','sign':'sign','roof':'metal','cloth':'cloth','frame':'frame','edge':'edge','lamp':'lamp'}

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
# The back wall is toward -Z, the veranda and the sign toward +Z.
green=rgb('315b57');teal=rgb('456968');rust=rgb('91533a');pine=rgb('564132')
ivory=rgb('dbcaa6');gold=rgb('c49a58');dark=rgb('292c2b')
def walls():
    p=vec(0,0,-1.69)
    for out,ax,w,d in [(Z,X,7.372,3.10),(-Z,-X,7.372,3.10),(X,-Z,3.10,7.372),(-X,Z,3.10,7.372)]:
        c=p+out*d
        count=round(2*w/3.612)
        for i in range(count):
            q=c+ax*w*((i+.5)*2/count-1)
            plane('brick',q+Y*2.087,ax*w/count,Y*1.902,1.,shades=[.67,.67,.84,.84])
        box('edge',c+Y*.643,(2*w,.146,.119),ivory*.75,(ax,Y,out))
        for s in [-1,1]:
            q=c+ax*s*(w-.161)
            box('stone',q+Y*2.212,(.37,3.41,.138),.821,(ax,Y,out))
            for i in range(7):
                box('edge',q+Y*(.84+.465*i)+out*.013,(.412,.041,.14),ivory*.84,(ax,Y,out),skip='b')
    box('stone',p-Y*.475,(14.896,2.079,6.385),.68,skip='d')
    box('edge',p+Y*3.872,(15.044,.143,6.517),pine)
    box('edge',p+Y*3.954,(15.252,.146,6.711),ivory)
    # Continuous plinth and concrete steps underneath the deck.
    box('stone',vec(0,-.644,3.143),(15.088,1.713,3.474),.82,skip='d')
    box('edge',vec(0,.202,3.164),(15.18,.081,3.471),grey)
    for i in range(18):
        z=1.474+.19*i
        for s in [-1,1]:
            box('wood',vec(s*3.778,.257,z),(7.542,.043,.184),u(.57,.823),skip='dblr')
    box('stone',vec(0,-.677,4.995),(3.769,1.648,.558),.696,skip='d')
    box('edge',vec(0,.137,5.013),(3.832,.05,.569),chalk*.77)
    for i in range(4):box('stone',vec(-5.631+i*3.754,.155,4.875),(3.745,.182,.056),.61)
walls()
def window(p,a,n,w,h,count,variant=0):
    ax=(a,Y,n)
    # Deep reveal, timber mullion and cast sill. Warm curtain glass.
    plane('frame',p+n*.021,a*(w*.5+.132),Y*(h*.5+.127),dark)
    uv=[(0,1),(1,1),(1,0),(0,0)] if not variant else [(1,1),(0,1),(0,0),(1,0)]
    plane('glass',p+n*.049,a*w*.5,Y*h*.5,.92,uv,[.87,.87,.75,.75])
    for s in [-1,1]:
        box('frame',p+n*.063+a*(s*(w*.5+.043)),(.124,h+.213,.145),teal,ax,skip='b')
        box('edge',p+n*.122+a*(s*(w*.5-.031)),(.034,h+.045,.045),ivory,ax,skip='b')
        box('frame',p+n*.076+Y*s*(h*.5+.05),(w+.263,.117,.161),green,ax,skip='b')
    for i in range(1,count):
        x=w*(i/count-.5)
        box('frame',p+n*.088+a*x,(.056,h,.106),green,ax,skip='b')
    box('frame',p+n*.096+Y*h*.251,(w,.069,.104),teal,ax,skip='b')
    box('edge',p+n*.106-Y*(h*.5+.182),(w+.446,.132,.344),chalk,ax,skip='b')
    box('edge',p+n*.073+Y*(h*.5+.164),(w+.419,.124,.254),ivory*.856,ax,skip='b')
    for s in [-1,1]:
        box('edge',p+n*.131+a*w*s*.39-Y*(h*.5+.286),(.111,.162,.232),ivory*.721,ax)
for side in [-1,1]:
    for j in [0,1]:
        window(vec(side*(2.875+j*2.78),2.047,1.41),X,Z,2.13,1.954,3,j)
        window(vec(side*7.372,2.002,-.344-j*2.687),-Z*side,X*side,1.93,1.86,3,1-j)
    window(vec(side*5.138,2.137,-4.79),-X,-Z,2.42,1.38,4)
def entry():
    center=vec(0,1.672,1.412)
    box('edge',center,(2.81,3.031,.212),dark,skip='b')
    box('frame',center+Z*.128,(2.689,2.933,.151),green)
    for s in [-1,1]:
        p=center+X*s*.621+Z*.227
        box('wood',p-Y*.261,(1.209,2.326,.115),.78)
        plane('glass',p+Y*.083+Z*.063,X*.475,Y*.651,.78)
        for k in [-1,1]:
            box('frame',p+Z*.068+X*k*.508+Y*.083,(.051,1.406,.068),green)
            box('frame',p+Z*.068+Y*(.083+k*.676),(1.068,.053,.065),teal)
        box('frame',p+Z*.073+Y*.27,(.976,.037,.065),green)
        box('frame',p+Z*.073+Y*.093,(.032,1.338,.065),green)
        box('edge',p+Z*.068-Y*1.011,(.91,.427,.041),pine)
        box('wood',p+Z*.091-Y*1.011,(.847,.367,.043),.791)
        handle=p+Z*.198-X*s*.552-Y*.236
        rod(handle-Y*.243,handle+Y*.243,.025,gold,8)
        for k in [-1,1]:rod(handle+Y*k*.237,handle+Y*k*.237-Z*.144,.022,gold,6)
    plane('glass',center+Z*.208+Y*1.145,X*1.22,Y*.184)
    for j in [-1,0,1]:box('frame',center+Z*.239+Y*1.147+X*j*.584,(.051,.413,.041),teal)
    box('edge',center+Y*1.568+Z*.148,(2.921,.178,.383),ivory)
    box('wood',vec(0,1.522,-4.874),(1.61,2.729,.201),.648)
    box('edge',vec(0,2.99,-4.836),(1.879,.132,.32),grey)
    for s in [-1,1]:box('frame',vec(.803*s,1.522,-4.981),(.067,2.759,.073),green)
entry()
def roof():
    # Long roof and a cross-gable projecting over the entrance.
    p=vec(0,3.991,-1.69)
    box('wood',p,(15.704,.143,6.934),.754)
    for s in [-1,1]:
        a=p+Z*s*3.49
        b=p+Y*1.926
        for i in range(5):
            q=(a+b)*.5+X*(i-2)*3.155
            plane('roof',q,X*s*1.579,(b-a)*.5,.85 if i in (0,3) else 1.)
        for k in [-1,1]:
            bar(a+X*7.843*k,b+X*7.843*k,.14,green)
        bar(a-X*7.91,a+X*7.91,.116,teal)
        end=p+X*s*7.382
        polygon('brick',[end+Z*s*3.17,end-Z*s*3.17,end+Y*1.872],.903,[(0,.58),(1,.58),(.5,0)])
        for k in range(5):
            box('frame',end+X*.079*s+Y*(.472+k*.121),(.135,.076,1.22-.098*k),green)
    bar(b-X*7.944,b+X*7.944,.119,teal)
    # Timber front gable, roof lip and mitred boards.
    c=vec(0,3.918,3.069)
    polygon('wood',[c-X*3.639,c+X*3.639,c+Y*2.321],.91,[(0,1),(1,1),(.5,0)])
    for i in range(10):
        wid=3.665*(1-i*.093)
        box('frame',c+Y*(.054+i*.224)+Z*.018,(wid*2,.021,.039),pine*.62)
    for s in [-1,1]:
        a=c+X*3.839*s-Z*2.639
        b=c+Y*2.476-Z*2.639
        plane('roof',(a+b)/2,Z*2.848*s,(b-a)/2,.962)
        bar(a+Z*2.861,b+Z*2.861,.16,teal)
        bar(a+Z*2.871-Y*.115,b+Z*2.871-Y*.115,.083,ivory)
        bar(a-Z*2.847,a+Z*2.878,.16,green)
    bar(b-Z*2.847,b+Z*2.878,.151,teal)
    box('wood',c-Y*.094-Z*.604,(7.357,.204,1.61),.783)
    # Old enamel sign, rim, support irons and three shielded gooseneck lamps.
    sign=c+Y*.577+Z*.272
    box('frame',sign,(6.57,1.329,.195),dark)
    box('frame',sign+Z*.111,(6.534,1.292,.063),gold)
    plane('sign',sign+Z*.146,X*3.239,Y*.616)
    for i in [-1,0,1]:
        q=sign+X*i*2.47
        box('frame',q-Z*.298,(.116,1.425,.409),iron)
        a=q+Y*.692
        rod(a,a+Y*.268,.026,iron)
        rod(a+Y*.268,a+Y*.268+Z*.542,.026,iron)
        rod(a+Y*.268+Z*.542,a+Y*.14+Z*.542,.026,iron)
        lamp=a+Y*.082+Z*.542
        ring('frame',lamp,Y,Z,.191,.049,.112,green,14,True)
        ring('lamp',lamp-Y*.037,Y,Z,.081,.152,.04,cream,12,True)
    # Vented metal stack and rear brick flue.
    for x,h in [(-5.096,2.271),(4.276,1.882)]:
        c=p+X*x+Y*1.12-Z*.61
        box('brick',c+Y*h*.46,(.702,h,.663),.932)
        box('stone',c+Y*h,(.832,.179,.78),.774)
        rod(c+Y*h,c+Y*(h+.604),.189,grey,12,True)
        ring('frame',c+Y*(h+.534),Y,X,.314,.087,.185,iron,14,True)
roof()
def porch():
    for s in [-1,1]:
        a=vec(4.576*s,3.713,1.411)
        # Red and ivory canvas with sagging panels over individual iron ribs.
        def point(u,v):
            x=(u-.5)*5.97
            drop=.672*v+.363*v**4+.049*sin(v*pi)*sin(u*7*pi)**2
            return a+X*x-Y*drop+Z*(3.448*v+.17*sin(v*pi))
        for i in range(28):
            for j in range(6):
                l=i/28;r=(i+1)/28;b=j/6;t=(j+1)/6
                polygon('cloth',[point(l,b),point(l,t),point(r,t),point(r,b)],.978,[(l,b),(l,t),(r,t),(r,b)],[.67+.29*b,.67+.29*t,.67+.29*t,.67+.29*b])
        # Drop valance, alternating dyed scallops and edge braid.
        for i in range(14):
            for j in range(6):
                l=(i+j/6)/14;r=(i+(j+1)/6)/14
                p,q=point(l,1),point(r,1)
                low=p-Y*(.203+.084*sin(j*pi/6));high=q-Y*(.203+.084*sin((j+1)*pi/6))
                polygon('cloth',[low,high,q,p],.904,[(l,1),(r,1),(r,.819),(l,.819)])
                rod(low,high,.009,ivory,4)
        for t in (0.,.333,.667,1.):
            rib=[point(t,k)-Y*.074-Z*.065 for k in np.linspace(0,1,7)]
            for p,q in zip(rib,rib[1:]):rod(p,q,.045,green,5)
        for x in [s*1.713,s*7.318]:
            foot=vec(x,.278,4.629)
            box('stone',foot+Y*.172,(.298,.354,.298),.866)
            box('frame',foot+Y*1.41,(.138,2.214,.138),green)
            for h in [.352,.41,2.055,2.241,2.312]:
                box('edge',foot+Y*h,(.207,.056,.207),ivory*.86)
            bar(foot+Y*1.786,foot+X*(.533 if abs(x)<3 else -.533)*s+Y*2.351,.072,teal)
            bar(foot+Y*1.713,foot-Z*.571+Y*2.432,.073,teal)
        box('frame',vec(4.58*s,2.611,4.661),(5.925,.144,.146),green)
        # Inner pergola columns terminate at the entrance gable.
        c=vec(1.724*s,.24,2.973)
        box('wood',c+Y*1.784,(.193,3.571,.193),.683)
        box('stone',c+Y*.276,(.313,.568,.313),.92)
        bar(c+Y*2.864,c+Y*3.569-X*.686*s,.107,teal)
        # Side lattice, waist-high terrace rail and wall trough.
        for j in range(8):
            x=s*(1.9+j*.751)
            box('frame',vec(x,.705,4.666),(.048,.853,.051),teal,skip='td')
        for h in [.457,1.103]:
            box('frame',vec(4.509*s,h,4.65),(5.604,.065,.069),green)
            box('frame',vec(7.325*s,h,3.053),(.069,.065,3.24),green)
        box('wood',vec(4.509*s,1.148,4.65),(5.612,.073,.146),1.01)
        for j in range(4):box('frame',vec(7.325*s,.705,1.744+j*.779),(.069,.861,.069),teal)
        for j in range(3):
            p=vec(s*(2.84+j*1.522),.774,4.64)
            for k in [-1,1]:bar(p-X*.703+Y*.31*k,p+X*.703-Y*.31*k,.042,teal)
        # Turned lamps and pendant globes.
        for j in [-1,1]:
            q=vec(4.58*s+j*1.38,2.409,3.387)
            rod(q,q+Y*.827,.013,bolt,5)
            ring('frame',q+Y*.112,Y,Z,.174,.059,.139,green,10,True)
            ring('lamp',q,Y,Z,.066,.081,.132,ivory,10,True)
        # Drainpipes follow the outer corners.
        for k in [-1,1]:
            p=vec(7.566*s,.276,-1.69+k*2.95)
            rod(p,p+Y*3.692,.073,teal,9)
            rod(p,p+X*.24*s-Y*.12,.079,teal,9)
            for i in range(3):
                q=p+Y*(.37+1.238*i)
                rod(q,q+Y*.075,.091,iron,9)
porch()
def table(p):
    # Cast pedestal feet, lacquered boards, ceramic saucer, mug and pepper pot.
    ring('frame',p,Y,X,.305,.278,.046,teal,14,True)
    rod(p+Y*.037,p+Y*.706,.058,green,9)
    ring('frame',p+Y*.669,Y,X,.119,.419,.042,iron,14,True)
    ring('wood',p+Y*.702,Y,X,.539,.539,.062,1.,32,True)
    ring('frame',p+Y*.708,Y,X,.543,.543,.031,teal,32)
    cup=p+Y*.768+Z*.137+X*.22
    ring('edge',cup,Y,X,.082,.101,.012,ivory,12,True)
    ring('edge',cup+Y*.012,Y,X,.036,.053,.084,cream,12,True)
    ring('edge',cup+Y*.096,Y,X,.046,.045,.001,pine*.47,12,True)
    pts=[cup+X*(.045+.038*sin(t))+Y*(.057+.026*cos(t)) for t in np.linspace(0,pi,7)]
    for a,b in zip(pts,pts[1:]):rod(a,b,.0067,ivory,4)
    for i in [-1,1]:
        sp=p+X*(.054*i)-Z*.196+Y*.766
        ring('edge',sp,Y,X,.035,.027,.093,cream if i==1 else pine,7,True)
        rod(sp+Y*.092,sp+Y*.11,.027,grey,7,True)
def chair(center,theta):
    # Slatted bistro chairs, metal legs splayed at ground level.
    axis=X*cos(theta)+Z*sin(theta)
    side=Z*cos(theta)-X*sin(theta)
    basis=(side,Y,-axis)
    for s in (-1,1):
        for k in (-1,1):
            a=center+axis*.184*k+side*.211*s
            rod(a,a+Y*.459-axis*k*.041,.023,green,6)
            if k==1:rod(a+Y*.429-axis*.04,a+Y*.913+axis*.076,.021,green,6)
        rod(center+Y*.419-axis*.19+side*.21*s,center+Y*.419+axis*.185+side*.21*s,.029,teal,5)
    for i in range(4):
        box('wood',center+Y*.454+axis*((i-1.5)*.117),(.494,.034,.105),u(.81,1.05),basis)
    tilt=.212
    ax=(side,Y*cos(tilt)+axis*sin(tilt),-axis*cos(tilt)+Y*sin(tilt))
    for j in range(3):
        box('wood',center+Y*(.699+j*.101)+axis*(.206+j*.024),(.508,.083,.045),.925,ax)
        for k in [-1,1]:
            q=center+Y*(.699+j*.101)+axis*(.206+j*.024)+side*.21*k
            rod(q+axis*.021,q+axis*.034,.012,iron,5,True)
for s in [-1,1]:
    for j in [0,1]:
        p=vec(s*(3.092+j*2.761),.278,3.126+u(-.11,.12))
        table(p)
        for k in [0,1]:
            theta=k*pi+u(-.396,.456)
            chair(p+vec(cos(theta),0,sin(theta))*u(.743,.935),theta)
def flowerBox(p):
    # Aged red planters, broad leaves and separate scarlet geranium heads.
    box('wood',p,(1.278,.245,.313),.883)
    box('edge',p+Y*.129,(1.341,.069,.349),rust)
    box('edge',p+Y*.169,(1.251,.044,.279),pine*.301)
    for s in [-1,1]:
        box('frame',p+X*.484*s-Z*.184,(.044,.374,.121),bolt)
        box('frame',p+X*.484*s-Y*.132,(.044,.046,.316),bolt)
        box('frame',p+X*.484*s+Z*.163,(.04,.231,.033),iron)
    for i in range(11):
        q=p+X*(i*.111-.548)+Y*.171+Z*u(-.058,.064)
        for j in range(6):
            t=u(0,tau);d=X*cos(t)+Z*sin(t);w=np.cross(d,Y)
            v=q+d*u(.065,.19)+Y*u(.079,.193)
            mid=(q+v)*.5+Y*.042
            c=rgb('526537')*u(.79,1.51)
            polygon('edge',[q,mid+w*.078,v],c)
            polygon('edge',[q,v,mid-w*.078],c*.76)
        if i%2==0:
            v=q+Y*u(.195,.307)+X*u(-.066,.066)
            rod(q,v,.007,rgb('647338'),4)
            for k in range(3):
                c=v+X*u(-.065,.065)+Z*u(-.056,.059)-Y*u(0,.034)
                col=rgb('b94030' if k<2 else 'd96646')
                ring('edge',c,Y,Z,.043,.039,.043,col,5,True)
for s in [-1,1]:
    for x in [2.559,6.45]:flowerBox(vec(x*s,1.094,4.812))
# Hinge and easel with a real, readable chalk menu.
q=vec(-1.081,.281,4.36)
for s in [-1,1]:
    a=q+Z*s*.348;b=q+Y*1.287
    o=unit(b-a);ax=(X,o,np.cross(X,o))
    for i in [-1,1]:box('wood',(a+b)*.5+X*i*.39,(.062,1.417,.072),.744,ax)
    box('wood',(a+b)*.5+o*.061,(.817,1.065,.063),.996,ax)
    if s>0:plane('menu',(a+b)*.5+o*.061+ax[2]*.039,X*.337,o*.478)
rod(q+Y*1.292-X*.443,q+Y*1.292+X*.443,.037,iron,8,True)
for i in [-1,1]:rod(q+Y*.309-Z*.28+X*i*.39,q+Y*.309+Z*.28+X*i*.39,.013,teal,6)
# Painted OPEN plate hanging by two lengths of wire.
c=vec(.627,1.747,1.838)
rot=.106
a=X*cos(rot)+Y*sin(rot);b=Y*cos(rot)-X*sin(rot)
box('edge',c,(.739,.224,.022),ivory,(a,b,Z))
plane('open',c+Z*.013,a*.358,b*.101)
for s in [-1,1]:rod(c+a*.293*s+b*.096,c+Y*.424-Z*.062,.004,iron,4)
# Wall condensers, grilles, wall-mounted cable run and service light.
for s in [-1,1]:
    c=vec(s*2.584,2.4,-5.012)
    box('edge',c,(1.067,.686,.349),chalk)
    ring('frame',c-Z*.191,-Z,Y,.274,.261,.034,iron,17,True)
    for k in range(11):
        h=-.226+k*.0454
        dx=sqrt(.254**2-h**2)
        rod(c-Z*.236+Y*h-X*dx,c-Z*.236+Y*h+X*dx,.012,ivory,5)
    for k in [-1,1]:bar(c-Y*.38+X*k*.306-Z*.188,c-Y*.38+X*k*.306+Z*.216,.051,teal)
    rod(c+X*.5*s,c+X*1.18*s,.033,grey)
    rod(c+X*1.18*s,c+X*1.18*s+Y*.982,.033,grey)
# Close the ridge at the back and add handrail brackets and strung lamps.
q=vec(0,3.913,-2.39)
polygon('wood',[q+X*3.801,q-X*3.801,q+Y*2.466],.84,[(0,1),(1,1),(.5,0)])
for s in [-1,1]:
    def lead(t):
        return vec((1.723+5.60*t)*s,2.573-.292*sin(t*pi),4.565)
    for i in range(16):
        rod(lead(i/16),lead((i+1)/16),.011,dark,5)
    for i in range(11):
        p=lead((i+.5)/11)
        rod(p,p-Y*.07,.027,bolt,6)
        c=p-Y*.141
        ring('lamp',c,Y,Z,.023,.049,.037,cream,8,True)
        ring('lamp',c+Y*.037,Y,Z,.049,.024,.044,cream,8)
    # A sign on each gable so that the café is legible when approached along the road.
    a=vec(7.507*s,3.619,-1.69)
    box('frame',a,(3.526,.664,.101),teal,(-s*Z,Y,X*s))
    plane('sign',a+X*s*.054,-Z*s*1.72,Y*.307)

def export():
    gltf={'asset':{'version':'2.0','generator':'Terrikon cafe'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'Cafe','mesh':0}],'meshes':[{'name':'Cafe','primitives':[]}],'materials':[],'accessors':[],'bufferViews':[],'images':[],'textures':[]}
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
        if tag in ('glass','sign'):
            mat.update(emissiveFactor=[.95,.78,.62] if tag=='glass' else [.36,.24,.155],emissiveTexture={'index':0})
        if tag=='lamp':mat['emissiveFactor']=[1.,.665,.283]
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
    assert total<2500000 and tris<30000 and len(batches)<=10
    with open('cafe.glb','wb') as out:
        out.write(struct.pack('<4sIIII',b'glTF',2,total,len(meta),0x4e4f534a))
        out.write(meta);out.write(struct.pack('<II',len(data),0x004e4942));out.write(data)
if __name__=='__main__':export()
